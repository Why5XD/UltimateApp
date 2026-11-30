"""Writes ChatGPT image prompts for every exercise the app shows WITHOUT a drawing, most common gym exercises first.
Output: tools/exercises/chatgpt-prompts.json  [{id, name, batch, prompt}]
The style text is the one that worked for "Lateral Raise - With Bands" (owner's test, 0.9.7)."""
import json, os, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = os.path.join(ROOT, 'data', 'exercises')
drawn = json.load(open(os.path.join(D, 'exercises-drawn.json')))
extra = json.load(open(os.path.join(D, 'exercises-extra.json')))
pics = json.load(open(os.path.join(D, 'extra-drawings.json')))
aliases = json.load(open(os.path.join(D, 'aliases.json')))  # duplicates of drawn exercises: no prompt needed
norm = lambda s: re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()
seen = {norm(e['name']) for e in drawn if e.get('drawings')}
todo = [e for e in extra if e.get('category') != 'stretching' and norm(e['name']) not in seen and e['id'] not in pics and e['id'] not in aliases]

# the exercises people do most in a normal gym (searched by name, in this order)
TOP = ['Barbell Curl', 'Side Lateral Raise', 'Seated Dumbbell Press', 'Dumbbell Bench Press', 'Incline Dumbbell Press',
  'Triceps Pushdown', 'Triceps Pushdown - Rope Attachment', 'Barbell Squat', 'Romanian Deadlift', 'Barbell Hip Thrust',
  'Dumbbell Flyes', 'Incline Dumbbell Flyes', 'Cable Crossover', 'Leg Extensions', 'Seated Cable Rows', 'One-Arm Dumbbell Row',
  'Close-Grip Front Lat Pulldown', 'Wide-Grip Lat Pulldown', 'Dips - Triceps Version', 'Dips - Chest Version', 'Pushups',
  'Chin-Up', 'Hammer Curls', 'Dumbbell Bicep Curl', 'Preacher Curl', 'EZ-Bar Curl', 'EZ-Bar Skullcrusher', 'Standing Dumbbell Triceps Extension',
  'Dumbbell Lunges', 'Barbell Lunge', 'Dumbbell Step Ups', 'Goblet Squat', 'Front Barbell Squat', 'Hack Squat', 'Leg Press',
  'Seated Calf Raise', 'Standing Calf Raises', 'Calf Press On The Leg Press Machine', 'Barbell Deadlift', 'Sumo Deadlift',
  'Barbell Shrug', 'Dumbbell Shrug', 'Upright Barbell Row', 'Front Dumbbell Raise', 'Reverse Flyes', 'Face Pull',
  'Machine Bench Press', 'Butterfly', 'Lying Leg Curls', 'Seated Leg Curl', 'Hanging Leg Raise', 'Crunches', 'Plank',
  'Russian Twist', 'Cable Crunch', 'Ab Roller', 'Mountain Climbers', 'Burpee', 'Box Jump (Multiple Response)', 'Glute Kickback',
  'Thigh Abductor', 'Thigh Adductor', 'Smith Machine Squat', 'Smith Machine Bench Press', 'Bent Over Two-Dumbbell Row', 'T-Bar Row with Handle']
by_name = {norm(e['name']): e for e in todo}
first = []
for n in TOP:
    e = by_name.get(norm(n))
    if e and e not in first: first.append(e)
EQ = ['dumbbell', 'barbell', 'cable', 'machine', 'body only', 'e-z curl bar', 'kettlebells', 'bands', 'medicine ball', 'exercise ball', 'other', 'foam roll', None]
CAT = ['strength', 'powerlifting', 'plyometrics', 'olympic weightlifting', 'cardio', 'strongman']
LVL = ['beginner', 'intermediate', 'expert']
rank = lambda e: (CAT.index(e.get('category')) if e.get('category') in CAT else 9, EQ.index(e.get('equipment')) if e.get('equipment') in EQ else 12,
                  LVL.index(e.get('level')) if e.get('level') in LVL else 3, e['name'])
rest = sorted((e for e in todo if e not in first), key=rank)
ordered = first + rest

STYLE = ('Make a new exercise illustration in EXACTLY the same style as the attached picture: black line art on a pure white '
         'background, no shading, no grey, no colour, no text, no shadows, no floor line. The same kind of muscular man with a plain '
         'face, wearing only shorts, barefoot, with muscles drawn as thin contour lines, and the same line thickness.')
EQUIP = {'body only': 'no equipment', 'e-z curl bar': 'an EZ curl bar', 'kettlebells': 'kettlebell(s)', 'bands': 'a resistance band',
         'foam roll': 'a foam roller', 'other': 'the equipment named in the exercise', None: 'the equipment named in the exercise'}
def short(steps, limit=520):
    out = ''
    for s in steps:
        s = s.strip()
        if not s: continue
        if len(out) + len(s) > limit: break
        out += (' ' if out else '') + s
    return out or 'Use the standard way this exercise is done.'
items = []
for i, e in enumerate(ordered):
    eq = EQUIP.get(e.get('equipment'), 'a ' + str(e.get('equipment')))
    prompt = (f"{STYLE}\n\nExercise: {e['name']} (equipment: {eq}).\nHow it is done: {short(e.get('instructions') or [])}\n\n"
              "Draw the SAME man TWICE, side by side, in one wide picture, at the same size and from the same camera angle (pick the angle "
              "that shows the movement most clearly, e.g. a side view for lying, rowing and bending exercises):\n"
              "LEFT: the starting position.\nRIGHT: the end position (the hardest point of the movement).\n\n"
              "Draw any equipment as simple black line art. Both men must stand (or lie) on the same height level, with plenty of white space around them.")
    items.append({'id': e['id'], 'name': e['name'], 'batch': i // 20 + 1, 'prompt': prompt})
json.dump(items, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chatgpt-prompts.json'), 'w'), indent=1, ensure_ascii=False)
print(len(items), 'prompts,', len(first), 'in the "most common" group,', items[-1]['batch'], 'batches of 20')
print([x['name'] for x in items[:25]])
