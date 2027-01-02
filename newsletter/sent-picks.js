// The picks we actually emailed, by day, as tip ids from engine/data/tips.
// From 2 Jan 2027 the build reads them from the sent email itself (sent-from-sendfox.js),
// so a day only needs an entry here to correct it.
// The next day's "Yesterday's picks" reports these. Without an entry it rebuilds
// them from the tips file, which is wrong when a later refresh changed the picks:
// on 26 Dec 2026 the emailed banker (Harrogate v Halifax) lost, but a refresh
// after the send swapped in Salford v Grimsby, which won.
// racing is the runner we emailed: new ratings on 28 Dec moved the top spot from
// Protektorat (5th) to Rubyball (2nd) after the send.
export default {
  "2026-12-26": {
    banker: "t_8586148_goals_3p5_under",
    acca: [
      "t_8557922_double_chance_X2",
      "t_8566773_double_chance_X2",
      "t_8557470_1x2_home",
      "t_8565636_1x2_home",
    ],
    builder: "t_8558056_bet_builder_builder",
  },
  "2026-12-27": {
    banker: "t_8558444_goals_3p5_under",
    acca: [
      "t_8558444_goals_3p5_under",
      "t_8574399_double_chance_1X",
      "t_8557784_double_chance_12",
      "t_8557779_goals_3p5_under",
    ],
    builder: "t_8557784_bet_builder_builder",
  },
  "2026-12-28": {
    banker: "t_8574301_btts_no",
    acca: [
      "t_8574450_1x2_away",
      "t_8574445_double_chance_1X",
      "t_8574301_btts_no",
    ],
    builder: "t_8574301_bet_builder_builder",
    racing: { time: "15:35", course: "Chepstow", horse: "Protektorat" },
  },
  "2026-12-29": {
    banker: "t_8586278_goals_3p5_under",
    acca: [
      "t_8565371_double_chance_1X",
      "t_8566225_1x2_home",
      "t_8566569_1x2_home",
      "t_8566520_btts_yes",
    ],
    builder: "t_8557971_bet_builder_builder",
    racing: { time: "14:40", course: "Leopardstown", horse: "Lossiemouth" },
  },
  "2026-12-30": {
    banker: "t_8557963_goals_3p5_under",
    acca: [
      "t_8558064_double_chance_12",
      "t_8557963_goals_3p5_under",
      "t_8557781_1x2_away",
      "t_8557985_btts_yes",
    ],
    builder: "t_8557991_bet_builder_builder",
    racing: { time: "13:30", course: "Taunton", horse: "Ignore The Door" },
  },
  "2026-12-31": {
    banker: "t_8620659_goals_3p5_under",
    acca: [
      "t_8620744_double_chance_12",
      "t_8620571_double_chance_12",
      "t_8620659_goals_3p5_under",
    ],
    builder: "t_8620744_bet_builder_builder",
    racing: { time: "14:06", course: "Punchestown", horse: "Thedevilscoachman" },
  },
  "2027-01-01": {
    banker: "t_8566232_goals_3p5_under",
    acca: [
      "t_8567074_double_chance_1X",
      "t_8566597_1x2_home",
      "t_8566175_btts_yes",
      "t_8566232_goals_3p5_under",
    ],
    builder: "t_8558075_bet_builder_builder",
    racing: { time: "14:25", course: "Southwell", horse: "Hitched" },
  },
  "2027-01-02": {
    banker: "t_8570314_goals_4p5_under",
    acca: [
      "t_8558000_double_chance_12",
      "t_8586087_double_chance_1X",
      "t_8558006_double_chance_1X",
      "t_8557775_1x2_home",
    ],
    builder: "t_8558000_bet_builder_builder",
    racing: { time: "12:55", course: "Ayr", horse: "Harbour Island" },
  },
};
