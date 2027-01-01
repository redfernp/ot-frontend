import test from "node:test";
import assert from "node:assert/strict";
import { pickCode, picksInEmail, racingCode, sentOn } from "../newsletter/sent-from-sendfox.js";

const link = (code) => `<a href="https://www.oddstips.co.uk/e/x/?r={{contact.fields.ref}}&amp;p=/a-page/&amp;k=${code}">x</a>`;
const nap = { time: "14:25", course: "Southwell (AW)", horse: "D'Artagnan St. Clair" };
const html = [pickCode("banker", "t_1_goals_3p5_under"), pickCode("acca", "t_2_1x2_home"), pickCode("acca", "t_3_btts_yes"), pickCode("builder", "t_4_bet_builder_builder"), racingCode(nap)].map(link).join("\n");
const picks = { banker: "t_1_goals_3p5_under", acca: ["t_2_1x2_home", "t_3_btts_yes"], builder: "t_4_bet_builder_builder", racing: nap };

test("the picks come back out of the email, awkward horse names included", () => {
  assert.deepEqual(picksInEmail(html), picks);
  assert.deepEqual(picksInEmail(html.replaceAll("&amp;", "&")), picks);
  assert.equal(picksInEmail('<a href="https://www.oddstips.co.uk/e/banker/?r=1&amp;p=/x/">x</a>'), null);
});
test("only that day's sent email counts, never a draft", () => {
  const c = (title, sent_at) => ({ title, sent_at, html });
  assert.deepEqual(sentOn([c("Daily Shortlist 2027-01-02 (UK)", "x")], "2027-01-02"), { sent: true, picks });
  assert.deepEqual(sentOn([c("Daily Shortlist 2027-01-02 (UK)", null)], "2027-01-02"), { sent: false, picks: null });
  assert.deepEqual(sentOn([c("Daily Shortlist 2027-01-01 (UK)", "x")], "2027-01-02"), { sent: false, picks: null });
});
