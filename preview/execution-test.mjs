import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {execFileSync} from "node:child_process"
import vm from "node:vm"
const source=readFileSync("preview/execution.js","utf8")
assert(!/\b(fetch\s*\(|localStorage|sessionStorage|innerHTML|eval\s*\(|indexedDB)/.test(source))
const {reservationCases,responseCases,executionPlans,reservationPython}=vm.runInNewContext(readFileSync("preview/akai-core.js","utf8")+"\n;"+source+"\n;({reservationCases,responseCases,executionPlans,reservationPython})",{Response})
for(const [run,base,total] of [[reservationCases,4,10],[responseCases,4,8]]){
  const before=run(false),after=run(true)
  assert.equal(before.filter(r=>r.ok).length,base)
  assert.equal(after.length,total)
  assert(after.every((r,i)=>r.ok&&r.label===before[i].label))
}
const row={id:"isolation",topic:"Concurrent reservations",excerpt:"serializing the writes",expires:Date.now()+900000}
assert.equal(executionPlans([row],()=>row).length,1)
assert.equal(executionPlans([row],()=>null).length,0)
for(const delta of [{expires:0},{id:"other"},{topic:"Other"},{excerpt:"irrelevant"}]){
  const altered={...row,...delta}
  assert.equal(executionPlans([altered],()=>altered).length,0)
}
// Run the exact reviewed Python example in a new temporary directory.
const tests=`
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

with TemporaryDirectory() as tmp, ThreadPoolExecutor(max_workers=2) as pool:
    path = tmp + "/booknest.sqlite"
    with closing(sqlite3.connect(path, isolation_level=None)) as db:
        db.executescript(SCHEMA)
        def pair(item, keys):
            start = Barrier(2)
            def attempt(key):
                start.wait(timeout=5)
                return reserve(path, item, key)
            return list(pool.map(attempt, keys))
        def state(item):
            return db.execute("SELECT units FROM inventory WHERE item=?", (item,)).fetchone()[0], db.execute("SELECT count(*) FROM decisions WHERE item=?", (item,)).fetchone()[0]
        for i in range(25):
            item = "BookNest's copy " + str(i)
            db.execute("INSERT INTO inventory VALUES (?,1)", (item,))
            keys = ("reader a", "reader b")
            decisions = pair(item, keys)
            assert sorted(decisions) == [False, True]
            assert state(item) == (0,2)
            assert pair(item, keys) == decisions
            assert state(item) == (0,2)
        db.execute("INSERT INTO inventory VALUES ('duplicates',2)")
        assert pair("duplicates", ("same","same")) == [True,True]
        assert state("duplicates") == (1,1)
        db.execute("INSERT INTO inventory VALUES ('empty',0)")
        assert pair("empty", ("a","b")) == [False,False]
        assert state("empty") == (0,2)
        db.execute("INSERT INTO inventory VALUES ('rollback',1)")
        db.execute("CREATE TRIGGER fail BEFORE INSERT ON decisions BEGIN SELECT RAISE(ABORT,'fixture'); END;")
        try:
            reserve(path, "rollback", "test")
            raise AssertionError("Expected failure")
        except sqlite3.IntegrityError:
            assert state("rollback") == (1,0)
        print("SQLite",sqlite3.sqlite_version,"25 races and replays, duplicate IDs, empty inventory and rollback passed")
`
console.log(execFileSync("python3",["-I","-c",reservationPython+tests],{encoding:"utf8",timeout:30000}).trim())
