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
};
