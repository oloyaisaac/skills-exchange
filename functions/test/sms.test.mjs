import test from "node:test";
import assert from "node:assert/strict";
import { normalisePhoneList } from "../lib/sms.js";
test("recipient lists are validated, de-duplicated and capped", () => {
  assert.deepEqual(normalisePhoneList("+256772000001, 0772000001; bad, +256772000002"), ["+256772000001", "0772000001", "+256772000002"]);
  assert.equal(normalisePhoneList(Array.from({length:30},(_,i)=>`07720000${String(i).padStart(2,"0")}`)).length,20);
  assert.deepEqual(normalisePhoneList(null), []);
});
