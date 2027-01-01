import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from ml.review import review
from ml.review.test_gallery import row

class LatestTests(unittest.TestCase):
    def test_link_only_verified_originals(self):
        from ml.review.latest import links
        old=dict(row(1),id='capture')
        new=dict(old,sample_id='new',session_id='primary_02',image_path='images/new.png')
        self.assertEqual(links([old],[new]),{'x1':new})
        for change in (dict(target='d'),dict(split='diagnostic'),dict(strokes=[[[0,0]]]),
                       dict(width=234),dict(image_sha256='other'),dict(id='new-attempt')):
            self.assertFalse(links([old],[dict(new,**change)]))
        self.assertFalse(links([old],[new,dict(new,sample_id='two')]))

    def test_migration_undo_and_role_boundary(self):
        from ml.review.latest import migrate
        with TemporaryDirectory() as tmp:
            source=Path(tmp)/'source'
            dest=Path(tmp)/'dest'
            source.mkdir()
            dest.mkdir()
            rows=[dict(row(i),id=str(i)) for i in (1,2)]
            (source/'queue.json').write_text(json.dumps(rows))
            (source/'images').mkdir()
            for r in rows:(source/r['image_path']).write_bytes(b'fixture')
            lookup={r['sample_id']:r for r in rows}
            with patch.object(review,'WORK',source):
                curator=review.Gallery(lookup,'curator','curator')
                curator.apply(['x1','x2'],'accept')
                curator.apply(['x1'],'uncertain')
                curator.undo()
                curator.db.close()
            original=(source/'gallery.sqlite3').read_bytes()
            new=dict(rows[0],sample_id='new',session_id='primary_04',image_path='images/new.png')
            migrate(source,dest,[new])
            with patch.object(review,'WORK',dest):
                curator=review.Gallery({'new':new},'curator','curator')
                self.assertEqual(curator.status('new'),{'decision':'accept'})
                self.assertFalse(review.collect({'new':new}))
                curator.undo()
                self.assertFalse(curator.current)
                curator.db.close()
            self.assertEqual((source/'gallery.sqlite3').read_bytes(),original)
