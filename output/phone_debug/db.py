import sqlite3,json,csv,pathlib
P=pathlib.Path("raw")
db=sqlite3.connect('file:raw/baya.db?mode=ro&immutable=1',uri=True)
db.row_factory=sqlite3.Row
db.execute('pragma query_only=on')
def rows(s):return [dict(r) for r in db.execute(s)]
if __name__=='__main__':
 print(rows('pragma integrity_check')[:1])
 for t, in db.execute("select name from sqlite_master where type='table'"):
  n=db.execute(f'select count(*) from "{t}"').fetchone()[0]
  print(t,n,','.join([r[1] for r in db.execute(f'pragma table_info("{t}")')]) if n and any(x in t for x in ['attempt','session','writ','activ','event','quiz','progress','assessment']) else '')
