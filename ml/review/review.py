"""Local adjudication of provisional Baybayin attempts. No synthetic labels."""
from collections import defaultdict, Counter, deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PureWindowsPath
import argparse
import hashlib
import json
import random
import re
import secrets
import sqlite3
import threading
from contextlib import closing
from ml.review.screen import screen, display_name

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "tmp/baya-review"
CURRENT = ROOT / "tmp/baya-review-new"
SCHEMA = """CREATE TABLE IF NOT EXISTS actions(
    id INTEGER PRIMARY KEY, mode TEXT NOT NULL, reviewer TEXT NOT NULL,
    at TEXT NOT NULL, payload TEXT NOT NULL, undo_of INTEGER UNIQUE REFERENCES actions(id))"""
GUIDES = ROOT / "apps/mobile/assets/illustrations/baybayin/gavino"
ASSETS = ROOT / "apps/mobile/public/assets/models/baybayin/v6-final"
LABELS = json.loads((ASSETS / "labels.json").read_bytes())
MAP = LABELS["base_modifier_mapping"]
DEFECTS = ["none", "bridge", "break", "missing-stroke", "extra-stroke", "loop", "wrong-mark",
           "missing-mark", "duplicate-mark", "misplaced-mark", "unrelated", "other", "uncertain"]
MODIFIERS = ["none", "above", "below", "virama", "not_applicable", "uncertain"]
CODE = re.compile(r"[A-Za-z0-9_-]{3,48}")
VOTE_KEYS = ("decision", "valid", "ambiguous", "observed", "modifier", "defect", "acceptable_variation")
SAMPLE_KEYS = ("sample_id", "image_path", "image_sha256", "strokes", "width", "height",
               "session_id", "participant_id", "target", "split")
MIB = 2**20


def sha(data):
    return hashlib.sha256(data).hexdigest()


def sample_digest(row):
    """Bind a vote to the immutable drawing and its assignment, independent of queue ordering."""
    sample = {key: row[key] for key in SAMPLE_KEYS}
    data = json.dumps(sample, allow_nan=False, sort_keys=True, separators=(",", ":")).encode()
    return sha(data)


def verify_binding(row, vote):
    if (row is None or row["sample_id"] != vote.get("sample_id")
            or row["image_sha256"] != vote.get("image_sha256")
            or sample_digest(row) != vote.get("review_digest")):
        raise ValueError("Missing or mismatched review provenance")


def check_zip(z):
    info = z.infolist()
    if len(info) > 50000 or sum(i.file_size for i in info) > 512*MIB:
        raise ValueError("Oversized archive")
    names = set()
    for i in info:
        f = PureWindowsPath(i.filename)
        if (f.anchor or ".." in f.parts or ":" in i.filename or (i.flag_bits & 1) or
                i.file_size > 64*MIB or i.file_size > 1000 * max(i.compress_size, 1) or
                i.filename in names or (i.external_attr >> 16) & 0o170000 == 0o120000):
            raise ValueError("Unsafe or duplicate archive entry")
        names.add(i.filename)


def check_writers(rows, writers):
    used = {}
    for row in rows:
        writer = writers.get(row["session_id"])
        if writer is None:
            continue
        if not CODE.fullmatch(writer) or used.setdefault(writer.casefold(), row["split"]) != row["split"]:
            raise ValueError("Invalid reviewer-supplied writer code or writer overlaps partitions")


def balanced(rows):
    # Randomize order inside each prompt and decision stratum, then cycle strata and classes.
    rng = random.Random(20261227)
    buckets = defaultdict(lambda: defaultdict(list))
    for row in rows:
        buckets[row["target"]][row["group"]].append(row)
    active = {}
    for target, by_group in buckets.items():
        queues = list(by_group.values())
        rng.shuffle(queues)
        for q in queues:
            rng.shuffle(q)
        active[target] = deque(queues)
    result = []
    while active:
        targets = list(active)
        rng.shuffle(targets)
        for target in targets:
            q = active[target].popleft()
            result.append(q.pop())
            if q:
                active[target].append(q)
            if not active[target]:
                del active[target]
    return result


def validate(vote):
    if not CODE.fullmatch(vote["reviewer"]) or vote["expert_confirmed"] is not True:
        raise ValueError("Explicit expert attestation required")
    if datetime.fromisoformat(vote["reviewed_at"]).tzinfo is None:
        raise ValueError("Missing timezone")
    token, modifier = vote["observed"], vote["modifier"]
    if modifier not in MODIFIERS or token not in LABELS["classes"] + ["uncertain"] or vote["defect"] not in DEFECTS:
        raise ValueError("Invalid category")
    status = vote["decision"]
    if status not in ("accept", "reject", "uncertain"):
        raise ValueError("Invalid decision")
    if ((token == "no_class") != (vote["defect"] == "unrelated")
            or (token == "no_class" and modifier != "not_applicable")):
        raise ValueError("Unrelated input requires no_class with no applicable modifier")
    if (vote["ambiguous"] is not (status == "uncertain") or vote["valid"] is not (status == "accept")
            or vote["acceptable_variation"] is not (status == "accept")):
        raise ValueError("Inconsistent review")
    if status == "accept" and (token not in MAP or token == "no_class" or
                               MAP[token][1] != modifier or vote["defect"] != "none"):
        raise ValueError("Check observed class, modifier and defect")
    if status == "reject" and (token == "uncertain" or modifier == "uncertain" or
                               vote["defect"] in ("none", "uncertain")):
        raise ValueError("Choose an actual defect, or mark uncertain")


def consensus(votes):
    if len(votes) > 3 or len({v["reviewer"].casefold() for v in votes}) != len(votes):
        raise ValueError("Reviewer must be independent")
    groups = Counter()
    for v in votes:
        validate(v)
        key = tuple(v[k] for k in VOTE_KEYS)
        groups[key] += 1
    if not groups or max(groups.values()) < 2:
        return None
    return dict(zip(VOTE_KEYS, groups.most_common(1)[0][0]))


def legacy_votes(rows, directory=None):
    path = (directory or WORK) / "votes.jsonl"
    votes = defaultdict(list)
    if path.exists():
        for line in path.read_text("utf-8").splitlines():
            v = json.loads(line)
            sid = v["sample_id"]
            verify_binding(rows.get(sid), v)
            votes[sid].append(v)
            consensus(votes[sid])
    return votes


def image_bytes(row):
    sid = row["sample_id"]
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", sid) or row["image_path"] != f"images/{sid}.png":
        raise ValueError("Unexpected review image path")
    source = WORK / row["image_path"]
    if source.is_symlink() or not source.is_file() or source.stat().st_size > 8*MIB:
        raise ValueError("Invalid PNG")
    data = source.read_bytes()
    if sha(data) != row["image_sha256"]:
        raise ValueError("Drawing changed")
    return data


def publish(rows, votes):
    # Only curator-documented aliases can group sessions for model fitting.
    mapping = WORK / "writers.json"
    writers = json.loads(mapping.read_bytes()) if mapping.exists() else {}
    check_writers(rows.values(), writers)
    output = []
    for sid, items in votes.items():
        row = rows[sid]
        for item in items:
            verify_binding(row, item)
        v = consensus(items)
        author = writers.get(row["session_id"])
        if v is None or v["ambiguous"] or not author or row["flags"]:
            continue
        image_bytes(row)
        data = {k: val for k, val in row.items() if k not in ("flags", "group")}
        output.append(dict(data, **v, reviewers=[i["reviewer"].casefold() for i in items],
                           review_digest=sample_digest(row),
                           expert_confirmed=True, reviewed_at=items[-1]["reviewed_at"],
                           writer_id=author.casefold(), writer_confirmed=True, source="original"))
    draft = WORK / "adjudicated.tmp"
    draft.write_text(json.dumps(output, allow_nan=False), encoding="utf-8")
    draft.replace(WORK / "adjudicated.json")
    print("Curated records exported", len(output), "of", len(rows))


def pending(rows, votes, reviewer):
    reviewer = reviewer.casefold()
    order = list(rows)
    random.Random(sha(reviewer.encode())).shuffle(order)
    return deque(r["sample_id"] for r in balanced([rows[k] for k in order])
                  if len(votes[r["sample_id"]]) < 3 and not consensus(votes[r["sample_id"]])
                  and all(v["reviewer"].casefold() != reviewer for v in votes[r["sample_id"]]))


def active_events(db, mode, reviewer=None):
    sql = """SELECT id, payload FROM actions
             WHERE mode=? AND undo_of IS NULL
               AND id NOT IN (SELECT undo_of FROM actions WHERE undo_of IS NOT NULL)"""
    params = [mode]
    if reviewer:
        sql += " AND reviewer=?"
        params.append(reviewer)
    for seq, data in db.execute(sql+" ORDER BY id", params):
        yield seq, json.loads(data)


def collect(rows):
    votes = legacy_votes(rows)
    path = WORK/"gallery.sqlite3"
    if not path.exists():
        return votes
    # Quick structural decisions have no observed identity. Only a personal,
    # explicit identification and complete evidence can enter adjudication.
    latest = {}
    with closing(sqlite3.connect(path)) as db:
        for _, items in active_events(db,"expert"):
            for v in items:
                latest[v["sample_id"],v["reviewer"]] = v
    for (sid,_),v in latest.items():
        verify_binding(rows.get(sid),v)
        if "observed" in v:
            consensus(votes[sid]+[v])
            votes[sid].append(v)
    return votes


class Gallery:
    """One local review identity. An undo is a new event, including after restart."""
    def __init__(self, rows, mode, reviewer):
        if mode not in ("expert","curator") or not CODE.fullmatch(reviewer):
            raise ValueError("Invalid reviewer code or mode")
        self.mode, self.reviewer = mode, reviewer.casefold()
        self.rows = rows
        self.attested = False
        self.db = sqlite3.connect(WORK/"gallery.sqlite3",check_same_thread=False)
        self.db.execute(SCHEMA)
        self.revision = self.version()
        self.current, self.locked, self.history = {}, set(), []
        self.available = set(rows)
        self.legacy = self.legacy_version()
        if mode=="expert":
            votes = collect(rows)
            for sid,items in legacy_votes(rows).items():
                for v in items:
                    if v["reviewer"].casefold()==self.reviewer:
                        self.current[sid] = v
                        self.locked.add(sid)
            for sid,items in votes.items():
                if (len(items)>=3 or consensus(items)) and not any(
                        v["reviewer"].casefold()==self.reviewer for v in items):
                    self.available.discard(sid)
        for seq,items in active_events(self.db,mode,self.reviewer):
            for item in items:
                verify_binding(rows.get(item["sample_id"]),item)
            self.remember(seq,items)

    def legacy_version(self):
        path = WORK/"votes.jsonl"
        return path.stat().st_mtime_ns if path.exists() else None

    def version(self):
        return self.db.execute("SELECT coalesce(max(id),0) FROM actions WHERE mode=?",
                               (self.mode,)).fetchone()[0]

    def remember(self,seq,items):
        before = {v["sample_id"]:self.current.get(v["sample_id"]) for v in items}
        self.history.append((seq,before))
        self.current.update({v["sample_id"]:v for v in items})

    def record(self,items,undo=None):
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            if self.version()!=self.revision or (self.mode=="expert" and self.legacy_version()!=self.legacy):
                raise ValueError("Another session changed the history. Restart the reviewer.")
            cursor = self.db.execute("INSERT INTO actions(mode,reviewer,at,payload,undo_of) VALUES(?,?,?,?,?)",
                (self.mode,self.reviewer,datetime.now(timezone.utc).isoformat(),json.dumps(items),undo))
        self.revision = cursor.lastrowid

    def apply(self,ids,decision,defect=None,observed=None):
        expert = self.mode=="expert"
        if (not isinstance(ids,list) or not 1<=len(ids)<=24 or len(set(ids))!=len(ids)
                or not set(ids)<=self.available-self.locked or decision not in ("accept","reject","uncertain")
                or (expert and (len(ids)!=1 or not self.attested))
                or (defect is not None and (decision!="reject" or defect not in DEFECTS[1:-1]))
                or (observed is not None and (not expert or observed not in MAP or decision=="uncertain"))):
            raise ValueError("Invalid review action")
        if len({self.rows[k]["target"] for k in ids})!=1:
            raise ValueError("Only one character at a time")
        items = []
        for sid in ids:
            row = self.rows[sid]
            image_bytes(row)
            item = dict(sample_id=sid,reviewer=self.reviewer,reviewed_at=datetime.now(timezone.utc).isoformat(),
                        review_digest=sample_digest(row),image_sha256=row["image_sha256"],
                        expert_confirmed=expert,decision=decision)
            if defect:
                item["defect"] = defect
            if observed is not None:
                item.update(observed=observed,modifier=MAP[observed][1],defect=defect or "none",
                            valid=decision=="accept",acceptable_variation=decision=="accept",ambiguous=False)
                validate(item)
            items.append(item)
        self.record(items)
        self.remember(self.revision,items)
        return ids

    def undo(self):
        if not self.history:
            raise ValueError("Nothing to undo")
        seq, before = self.history[-1]
        self.record([],seq)
        self.history.pop()
        for sid,item in before.items():
            if item:
                self.current[sid] = item
            else:
                self.current.pop(sid,None)
        return list(before)

    def status(self,sid):
        v = self.current.get(sid,{})
        return {k:v[k] for k in ("decision","defect","observed") if k in v}


def serve(rows, reviewer, port=5393, mode="curator", launch=False, collection=""):
    session = Gallery(rows,mode,reviewer)
    # Keep existing bookmarks for the archived collection only.
    scope = sha((("" if collection=="Legacy" else collection)+mode+session.reviewer).encode())[:20]
    curator = mode=="curator"
    secret = secrets.token_urlsafe(24)
    prefix = "/"+secret+"/"
    lock = threading.Lock()
    template = Path(__file__).with_name("review.html").read_bytes()
    ranks = screen(list(rows.values()))
    labels = {t:display_name(t) for t in LABELS["classes"][:-1]}
    if not set(r["target"] for r in rows.values())<=labels.keys():
        raise ValueError("Unexpected target")
    # Curators see grouped references. Independent reviewers get a mixed,
    # blinded queue without prompt, scores, flags or other people's decisions.
    order = list(rows)
    if not curator:
        random.Random(sha(session.reviewer.encode())).shuffle(order)
    order.sort(key=lambda key:ranks[key][0],reverse=True)
    seen = Counter()
    cards = []
    for sid in order:
        if sid not in session.available:
            continue
        t = rows[sid]["target"]
        seen[t]+=1
        card = dict(id=sid,priority=seen[t]<=24,locked=sid in session.locked)
        if curator:
            card.update(target=t,reason=ranks[sid][1][:1])
        cards.append(card)
    if not curator:
        # Interleave high-priority characters; positions reveal no class grouping.
        buckets = defaultdict(deque)
        for c in cards:
            buckets[rows[c["id"]]["target"]].append(c)
        cards = []
        rng = random.Random(sha(session.reviewer.encode()))
        while any(buckets.values()):
            targets = list(buckets)
            rng.shuffle(targets)
            cards.extend(buckets[t].popleft() for t in targets if buckets[t])

    def changes(ids):
        return dict(revision=session.revision,canUndo=bool(session.history),
                    changes={sid:session.status(sid) for sid in ids})

    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args):
            pass

        def send(self,data,mime="application/json",status=200):
            if not isinstance(data,bytes):
                data=json.dumps(data).encode()
            self.send_response(status)
            self.send_header("Cache-Control","no-store")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Content-Type",mime)
            self.send_header("Content-Length",str(len(data)))
            self.send_header("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if not self.path.startswith(prefix):
                return self.send({},status=404)
            route = self.path[len(prefix):]
            if not route:
                return self.send(template,"text/html; charset=utf-8")
            if route=="gallery":
                with lock:
                    return self.send(dict(mode=mode,labels=labels,attested=session.attested,
                        collection=collection,scope=scope,cards=cards,
                        defects=DEFECTS[1:-1],**changes(session.current.keys() & session.available)))
            kind,_,key = route.partition("/")
            if kind=="guide" and curator and key in labels:
                return self.send((GUIDES/(key+".png")).read_bytes(),"image/png")
            if kind=="ink" and key in session.available:
                try:
                    return self.send(image_bytes(rows[key]),"image/png")
                except (ValueError,OSError):
                    return self.send({},status=409)
            self.send({},status=404)

        def do_POST(self):
            if self.path!=prefix+"action" or self.headers.get("Origin")!=origin:
                return self.send({},status=403)
            try:
                length=int(self.headers.get("Content-Length","0"))
                if not 0<length<=4096:
                    raise ValueError()
                body=json.loads(self.rfile.read(length))
                with lock:
                    if body["revision"]!=session.revision:
                        return self.send({},status=409)
                    if body["action"]=="attest" and not curator:
                        session.attested=True
                        ids=[]
                    elif body["action"]=="undo":
                        ids=session.undo()
                    else:
                        ids=session.apply(body["ids"],body["action"],body.get("defect"),body.get("observed"))
                    self.send(changes(ids))
            except (TypeError,KeyError,ValueError,OSError,sqlite3.Error):
                self.send({},status=400)

    with closing(session.db), ThreadingHTTPServer(("127.0.0.1",port),Handler) as server:
        origin=f"http://127.0.0.1:{server.server_port}"
        print(origin+prefix,flush=True)
        if launch:
            import webbrowser
            webbrowser.open(origin+prefix)
        server.serve_forever()


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--port",type=int,default=5393)
    ap.add_argument("--no-open",action="store_true")
    ap.add_argument("--legacy",action="store_true",help="Open the previous 5,310-drawing workspace")
    group=ap.add_mutually_exclusive_group()
    group.add_argument("--curator",nargs="?",const="curator")
    group.add_argument("--reviewer")
    group.add_argument("--export",action="store_true")
    args=ap.parse_args()
    collection="Legacy"
    if not args.legacy:
        from ml.review.latest import ensure, NAME, validate_queue
        ensure()
        WORK=CURRENT
        collection=NAME
    items=json.loads((WORK/"queue.json").read_bytes())
    if not args.legacy:
        validate_queue(items)
    records={r["sample_id"]:r for r in items}
    if len(items)!=len(records):
        raise ValueError("Duplicate sample")
    if args.export:
        publish(records,collect(records))
        if not args.legacy:
            from ml.v7_colab.snapshot import make_snapshot
            snapshot=make_snapshot(latest=True)
            draft=WORK/"supervision.tmp"
            draft.write_text(json.dumps(snapshot,sort_keys=True,allow_nan=False),encoding="utf8")
            draft.replace(WORK/"supervision.json")
            print("New_datasets notebook snapshot",WORK/"supervision.json")
    else:
        serve(records,args.reviewer or args.curator or "curator",args.port,
              "expert" if args.reviewer else "curator",not args.no_open,collection)
