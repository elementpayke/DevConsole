import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { encodeQrModules } from "../src/lib/qr/qrEncode";

function finderOk(modules: boolean[][], row: number, col: number) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const dark =
        r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      assert.equal(modules[row + r][col + c], dark);
    }
  }
}

describe("encodeQrModules", () => {
  it("draws finder patterns for an authenticator setup URI", () => {
    const uri =
      "otpauth://totp/ElementPay:user%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=ElementPay&algorithm=SHA1&digits=6&period=30";
    const modules = encodeQrModules(uri);
    assert.ok(modules.length >= 21);
    finderOk(modules, 0, 0);
    finderOk(modules, 0, modules.length - 7);
    finderOk(modules, modules.length - 7, 0);
  });
});
