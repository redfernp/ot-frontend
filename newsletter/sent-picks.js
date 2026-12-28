// The picks we actually emailed, by day, as tip ids from engine/data/tips.
// The next day's "Yesterday's picks" reports these. Without an entry it rebuilds
// them from the tips file, which is wrong when a later refresh changed the picks:
// on 26 Dec 2026 the emailed banker (Harrogate v Halifax) lost, but a refresh
// after the send swapped in Salford v Grimsby, which won.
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
  },
};
