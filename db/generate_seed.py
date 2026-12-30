"""Writes db/seed.sql: 8 Hyderabad teams, 88 players, 14 T20 matches with ball-by-ball deliveries.

The matches are simulated with a fixed random seed, so running this again gives the same file.
Run from the project root:  python3 db/generate_seed.py
"""

import random
from datetime import date, timedelta
from pathlib import Path

OUT = Path(__file__).with_name("seed.sql")
OVERS = 20

TEAMS = [  # (name, short_name, players in batting order: 4 batters, 1 keeper, 2 all-rounders, 4 bowlers)
    ("Banjara Hills Blazers", "BHB", ["Aarav Reddy", "Nikhil Goud", "Faizan Qureshi", "Bharat Kulkarni", "Sathvik Rao",
                                     "Harsha Vemula", "Imtiaz Baig", "Pavan Chary", "Lokesh Murthy", "Zaid Ansari", "Tejas Naidu"]),
    ("Charminar Chargers", "CMC", ["Mujtaba Hussain", "Anirudh Sastry", "Rehan Mirza", "Kalyan Prasad", "Owais Siddiqui",
                                  "Chaitanya Raju", "Sameer Ali", "Shoaib Qadri", "Venkatesh Goud", "Umair Farooqui", "Ritesh Jain"]),
    ("Gachibowli Gladiators", "GBG", ["Karthik Menon", "Abhinav Deshpande", "Dhruv Agarwal", "Sumanth Reddy", "Rohan Pillai",
                                     "Akhil Varghese", "Siddharth Iyer", "Praveen Nair", "Kunal Bhatia", "Eshwar Rao", "Vinay Thomas"]),
    ("Secunderabad Sentinels", "SCS", ["Joel D'Souza", "Ganesh Murthy", "Arnav Kapoor", "Vivek Anand", "Ryan Fernandes",
                                      "Darshan Patil", "Santosh Goud", "Clement Joseph", "Madhav Chary", "Mahesh Yadagiri", "Neil Mathews"]),
    ("Kukatpally Kings", "KPK", ["Srikanth Naidu", "Uday Kandula", "Bhargav Raju", "Jayanth Reddy", "Hemanth Kumar",
                                "Vamsi Prasad", "Tarun Chowdary", "Raghav Sastry", "Naveen Goud", "Sudheer Bollam", "Omkar Rao"]),
    ("Jubilee Hills Jaguars", "JHJ", ["Aditya Bhupal", "Rishi Malhotra", "Vikram Jagan", "Arjun Kamineni", "Yash Agarwal",
                                     "Kabir Sethi", "Nihal Reddy", "Pranav Rao", "Zeeshan Ahmed", "Gautam Pinnamaneni", "Ishaan Mehta"]),
    ("Golconda Giants", "GLG", ["Irfan Mohiuddin", "Harish Bairi", "Abdul Rahman", "Shiva Teja", "Yusuf Khader",
                               "Suhail Pasha", "Ajay Goud", "Asif Shakeel", "Rakesh Chary", "Farhan Lateef", "Deepak Naik"]),
    ("HITEC City Hurricanes", "HCH", ["Rahul Kondapalli", "Vishal Bansal", "Kaushik Rao", "Mihir Sanghvi", "Ankit Saboo",
                                     "Charan Gaddam", "Vijay Kambhampati", "Sandeep Nalla", "Prateek Saxena", "Varun Ramesh", "Tanmay Reddy"]),
]
ROLES = ["batter"] * 4 + ["wicket_keeper"] + ["all_rounder"] * 2 + ["bowler"] * 4

BIRTH_PLACES = [  # fictional bios: towns in Telangana and nearby
    "Hyderabad", "Secunderabad", "Warangal", "Karimnagar", "Nizamabad", "Khammam", "Nalgonda",
    "Mahabubnagar", "Adilabad", "Siddipet", "Suryapet", "Mancherial", "Vijayawada", "Guntur",
    "Visakhapatnam", "Nellore", "Kurnool", "Bengaluru", "Chennai", "Pune",
]

UPPAL = "Rajiv Gandhi Stadium, Uppal"
GYMKHANA = "Gymkhana Ground, Secunderabad"
LB = "LB Stadium, Basheerbagh"
GACHI = "Gachibowli Cricket Ground"

HOME_GROUNDS = {  # the same grounds as migration 0002
    "BHB": "LB Stadium, Basheerbagh", "CMC": "Quli Qutb Shah Stadium, Charminar",
    "GBG": "Gachibowli Cricket Ground", "SCS": "Gymkhana Ground, Secunderabad",
    "KPK": "Kukatpally Cricket Ground", "JHJ": "Jubilee Hills Cricket Ground",
    "GLG": "Golconda Cricket Ground", "HCH": "Rajiv Gandhi Stadium, Uppal",
}

# (team1, team2, venue, start_time SQL, status). Teams are 1-based ids in TEAMS order.
def ist(days, time):
    """A start time `days` from today (negative = past), at `time` Hyderabad time."""
    return (f"(date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + interval '{days} days' "
            f"+ time '{time}') AT TIME ZONE 'Asia/Kolkata'")

MATCHES = [
    (1, 2, UPPAL,    ist(-12, "19:30"), "completed"),
    (3, 4, GYMKHANA, ist(-11, "19:30"), "completed"),
    (5, 6, LB,       ist(-10, "15:30"), "completed"),
    (7, 8, GACHI,    ist(-10, "19:30"), "completed"),
    (1, 3, UPPAL,    ist(-8, "19:30"),  "completed"),
    (2, 5, LB,       ist(-6, "19:30"),  "completed"),
    (4, 7, GYMKHANA, ist(-4, "15:30"),  "completed"),
    (6, 8, GACHI,    ist(-4, "19:30"),  "completed"),
    (1, 5, UPPAL,    ist(-2, "19:30"),  "completed"),
    (2, 7, LB,       "now() - interval '2 hours 20 minutes'", "live"),   # second innings under way
    (3, 6, GACHI,    "now() - interval '45 minutes'", "live"),           # first innings under way
    (4, 8, GYMKHANA, ist(1, "19:30"),   "upcoming"),
    (5, 8, UPPAL,    ist(2, "19:30"),   "upcoming"),
    (2, 4, LB,       ist(3, "19:30"),   "upcoming"),
]
LIVE_STOP = {10: (2, 74), 11: (1, 57)}  # match id -> (innings to stop in, legal balls bowled in it)

# Chance of each result off a legal ball, by batting position: 0, 1, 2, 3, 4, 6, out
OUTCOMES = [0, 1, 2, 3, 4, 6, "W"]
WEIGHTS = {
    "top":  [34, 36, 9, 1, 12, 5, 4.3],
    "mid":  [32, 36, 9, 1, 11, 6, 5.5],
    "tail": [45, 30, 6, 0.5, 6, 2, 9],
}
WICKETS = (["caught"] * 56 + ["bowled"] * 19 + ["lbw"] * 12 + ["run_out"] * 7 + ["stumped"] * 4 + ["hit_wicket"] * 2)


def tier(position):
    return "top" if position < 4 else "mid" if position < 7 else "tail"


def ball_outcome(rng, position, over):
    weights = list(WEIGHTS[tier(position)])
    if over < 6:     # powerplay: more fours
        weights[4] += 2
    if over >= 16:   # death overs: more big hits, more wickets
        weights[0] -= 5; weights[4] += 2; weights[5] += 2.5; weights[6] += 2
    return rng.choices(OUTCOMES, weights)[0]


def pick_bowlers(rng, bowling_ids):
    """Bowler for each of the 20 overs: max 4 overs each, never two overs in a row."""
    # Positions 5-10 bowl (2 all-rounders, 4 bowlers). Specialists open and close.
    pool = bowling_ids[5:]
    while True:
        left = {p: 4 for p in pool}
        plan, prev = [], None
        ok = True
        for over in range(OVERS):
            options = [p for p in pool if left[p] > 0 and p != prev]
            if not options:
                ok = False
                break
            weights = [left[p] * (2 if p in pool[2:] else 1) for p in options]
            prev = rng.choices(options, weights)[0]
            left[prev] -= 1
            plan.append(prev)
        if ok:
            return plan


def simulate_innings(rng, batting_ids, bowling_ids, target=None, stop_after_legal=None):
    """Returns the deliveries as dicts. Stops at 10 wickets, 20 overs, the target, or stop_after_legal."""
    bowlers = pick_bowlers(rng, bowling_ids)
    striker, non_striker, next_in = 0, 1, 2   # indexes into batting order
    runs = wickets = legal = 0
    rows = []
    for over in range(OVERS):
        ball = 1
        while ball <= 6:
            row = dict(over=over, ball=ball, striker=batting_ids[striker], non_striker=batting_ids[non_striker],
                       bowler=bowlers[over], rb=0, rx=0, extra=None, wicket=None, out=None)
            r = rng.random()
            if r < 0.035:                                   # wide
                row.update(extra="wide", rx=5 if rng.random() < 0.08 else 1)
                crossed = (row["rx"] - 1) % 2 == 1
            elif r < 0.043:                                 # no-ball: batter can still score
                hit = rng.choices([0, 1, 2, 4, 6], [40, 35, 8, 12, 5])[0]
                row.update(extra="no_ball", rx=1, rb=hit)
                crossed = hit % 2 == 1
            elif r < 0.068:                                 # leg byes and byes
                row.update(extra="leg_bye" if rng.random() < 0.8 else "bye",
                           rx=rng.choices([1, 2, 4], [70, 10, 20])[0])
                crossed = row["rx"] % 2 == 1
            else:
                result = ball_outcome(rng, striker, over)
                if result == "W":
                    how = rng.choice(WICKETS)
                    out_index = striker
                    if how == "run_out" and rng.random() < 0.4:
                        out_index = non_striker
                    row.update(wicket=how, out=batting_ids[out_index])
                    wickets += 1
                    if wickets == 10:
                        rows.append(row)
                        return rows
                    if out_index == striker:
                        striker = next_in
                    else:
                        non_striker = next_in
                    next_in += 1
                    crossed = False
                else:
                    row["rb"] = result
                    crossed = result % 2 == 1
            rows.append(row)
            runs += row["rb"] + row["rx"]
            if crossed:
                striker, non_striker = non_striker, striker
            if row["extra"] in (None, "leg_bye", "bye"):
                ball += 1
                legal += 1
            if target is not None and runs >= target:
                return rows
            if stop_after_legal is not None and legal >= stop_after_legal:
                return rows
        striker, non_striker = non_striker, striker      # end of over
    return rows


def total(rows):
    return sum(r["rb"] + r["rx"] for r in rows), sum(1 for r in rows if r["wicket"])


def plural(n, word):
    return f"{n} {word}" if n == 1 else f"{n} {word}s"


def sql_text(value):
    return "NULL" if value is None else "'" + str(value).replace("'", "''") + "'"


def main():
    player_ids, next_player = {}, 1   # team id -> list of player ids in batting order
    lines = [
        "-- Sample data: fictional teams and players named after places in Hyderabad.",
        "-- Generated by db/generate_seed.py (edit that, then run it): do not edit by hand.",
        "-- Run as cricket_dev after `alembic upgrade head`, on empty tables.",
        "-- Ids are fixed so rows can refer to each other; the sequences are moved on at the end.",
        "",
        "BEGIN;",
        "",
        "INSERT INTO teams (id, name, short_name, home_ground) OVERRIDING SYSTEM VALUE VALUES",
        ",\n".join(f"    ({i}, {sql_text(name)}, '{short}', {sql_text(HOME_GROUNDS[short])})" for i, (name, short, _) in enumerate(TEAMS, 1)) + ";",
        "",
        "INSERT INTO players (id, team_id, name, role, date_of_birth, birth_place) OVERRIDING SYSTEM VALUE VALUES",
    ]
    player_rows = []
    bio_rng = random.Random(1221)   # its own generator, so the simulated matches below stay the same
    first_dob = date(1990, 1, 1)
    dob_range = (date(2006, 12, 31) - first_dob).days
    for team_id, (_, _, names) in enumerate(TEAMS, 1):
        player_ids[team_id] = []
        for name, role in zip(names, ROLES):
            dob = first_dob + timedelta(days=bio_rng.randint(0, dob_range))
            place = bio_rng.choice(BIRTH_PLACES)
            player_rows.append(f"    ({next_player}, {team_id}, {sql_text(name)}, '{role}', '{dob}', {sql_text(place)})")
            player_ids[team_id].append(next_player)
            next_player += 1
    lines += [",\n".join(player_rows) + ";", ""]

    rng = random.Random(2026)
    match_rows, innings_rows, delivery_blocks = [], [], []
    innings_id = delivery_id = 0
    for match_id, (t1, t2, venue, start, status) in enumerate(MATCHES, 1):
        result = None
        innings = []
        if status != "upcoming":
            stop_in, stop_at = LIVE_STOP.get(match_id, (None, None))
            while True:   # re-simulate until the match is usable (no tie; live match not already over)
                first, second = (t1, t2) if rng.random() < 0.5 else (t2, t1)
                inns1 = simulate_innings(rng, player_ids[first], player_ids[second],
                                         stop_after_legal=stop_at if stop_in == 1 else None)
                runs1, _ = total(inns1)
                if stop_in == 1:
                    if total(inns1)[1] < 6:
                        innings = [(first, second, inns1)]
                        break
                    continue
                inns2 = simulate_innings(rng, player_ids[second], player_ids[first], target=runs1 + 1,
                                         stop_after_legal=stop_at if stop_in == 2 else None)
                runs2, wkts2 = total(inns2)
                if stop_in == 2:
                    if runs2 < runs1 - 25 or runs2 > runs1 - 5 or wkts2 > 5:
                        continue
                elif runs2 == runs1:
                    continue
                elif runs2 > runs1:
                    result = f"{TEAMS[second - 1][0]} won by {plural(10 - wkts2, 'wicket')}"
                else:
                    result = f"{TEAMS[first - 1][0]} won by {plural(runs1 - runs2, 'run')}"
                innings = [(first, second, inns1), (second, first, inns2)]
                break

        match_rows.append(f"    ({match_id}, {t1}, {t2}, {sql_text(venue)}, {start}, {OVERS}, '{status}', {sql_text(result)})")
        for number, (bat, bowl, rows) in enumerate(innings, 1):
            innings_id += 1
            innings_rows.append(f"    ({innings_id}, {match_id}, {number}, {bat}, {bowl})")
            runs, wkts = total(rows)
            block = [f"-- Match {match_id}, innings {number}: {TEAMS[bat - 1][1]} {runs}/{wkts}",
                     "INSERT INTO deliveries (id, innings_id, seq, over_number, ball_number, striker_id, non_striker_id, "
                     "bowler_id, runs_batter, runs_extras, extra_type, wicket_type, player_out_id) OVERRIDING SYSTEM VALUE VALUES"]
            values = []
            for seq, r in enumerate(rows, 1):
                delivery_id += 1
                values.append(f"    ({delivery_id}, {innings_id}, {seq}, {r['over']}, {r['ball']}, {r['striker']}, "
                              f"{r['non_striker']}, {r['bowler']}, {r['rb']}, {r['rx']}, {sql_text(r['extra'])}, "
                              f"{sql_text(r['wicket'])}, {r['out'] if r['out'] else 'NULL'})")
            block += [",\n".join(values) + ";", ""]
            delivery_blocks.append("\n".join(block))

    lines += ["INSERT INTO matches (id, team1_id, team2_id, venue, start_time, overs_limit, status, result_text) "
              "OVERRIDING SYSTEM VALUE VALUES", ",\n".join(match_rows) + ";", "",
              "INSERT INTO innings (id, match_id, innings_number, batting_team_id, bowling_team_id) "
              "OVERRIDING SYSTEM VALUE VALUES", ",\n".join(innings_rows) + ";", ""]
    lines += delivery_blocks
    for table in ["teams", "players", "matches", "innings", "deliveries"]:
        lines.append(f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}));")
    lines += ["", "COMMIT;", ""]
    OUT.write_text("\n".join(lines))
    print(f"Wrote {OUT}: {next_player - 1} players, {len(match_rows)} matches, {innings_id} innings, {delivery_id} deliveries")


if __name__ == "__main__":
    main()
