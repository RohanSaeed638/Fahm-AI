import type { Concept, Misconception, Question } from "./types";

export const COURSE = {
  subject: "Computer Science",
  course: "Programming Fundamentals",
  unit: "Python Fundamentals",
  topic: "Functions",
};

export const concepts: Concept[] = [
  {
    id: "variables",
    name: "Variables & assignment",
    topic: "Foundations",
    summary: "A variable is a name bound to a value; assignment binds it.",
    prerequisites: [],
    explanations: {
      simple: "A variable is a name that points to a value. `x = 5` makes the name x point to 5. Changing x later does not change other names that already pointed to 5.",
      stepByStep: "1) Python evaluates the right side of `=`. 2) It binds the left-hand name to that result. 3) Later statements use the current binding. 4) `b = a` copies the value a points to at that moment — it does not link the two names.",
      analogy: "Think of a name tag stuck on a box. `b = a` sticks a second tag on the same box contents at that moment. Moving the `a` tag to a new box later leaves the `b` tag where it was.",
    },
    example: {
      title: "Rebinding a name",
      code: "a = 5\nb = a\na = 10\nprint(b)  # 5",
      walkthrough: "b was bound to 5 when `b = a` ran. Rebinding a afterwards does not affect b.",
    },
  },
  {
    id: "conditionals",
    name: "Conditionals",
    topic: "Foundations",
    summary: "if / elif / else choose which block of code runs.",
    prerequisites: ["variables"],
    explanations: {
      simple: "An if/elif/else chain checks conditions from top to bottom and runs only the first block whose condition is true.",
      stepByStep: "1) Test the `if` condition. 2) If true, run its block and skip every elif/else. 3) Otherwise test the next `elif`. 4) `else` runs only if nothing before it matched.",
      analogy: "Like a series of doors: you walk through the first one that is open and ignore the rest.",
    },
    example: {
      title: "First match wins",
      code: "x = 5\nif x > 3:\n    print('A')\nelif x > 1:\n    print('B')\n# prints A only",
      walkthrough: "x > 3 is true so A prints; the elif is never evaluated.",
    },
  },
  {
    id: "function-definition",
    name: "Function definition",
    topic: "Functions",
    summary: "`def` creates a function; its body runs only when called.",
    prerequisites: ["variables"],
    explanations: {
      simple: "`def name():` saves a block of code under a name. Nothing inside runs until you call it with `name()`.",
      stepByStep: "1) Python reads `def` and stores the function object under its name. 2) The body is NOT executed. 3) A call like `f()` runs the body. 4) Writing just `f` refers to the function without calling it.",
      analogy: "A recipe written in a cookbook is not a meal. Writing the recipe (def) and cooking it (calling) are separate steps.",
    },
    example: {
      title: "Define then call",
      code: "def hello():\n    print('hi')\n\nprint('start')\nhello()",
      walkthrough: "Output is `start` then `hi`. The def line alone prints nothing.",
    },
  },
  {
    id: "parameters-arguments",
    name: "Parameters & arguments",
    topic: "Functions",
    summary: "Parameters are names in the definition; arguments are the values passed in a call.",
    prerequisites: ["function-definition"],
    explanations: {
      simple: "A parameter is the placeholder name in `def f(x)`. An argument is the actual value in `f(3)`. Arguments are matched to parameters by position (unless you use keywords).",
      stepByStep: "1) `def f(a, b)` declares parameters a and b. 2) `f(10, 2)` supplies arguments 10 and 2. 3) Python binds a=10, b=2 by position. 4) Variable names at the call site do not matter — only the order.",
      analogy: "Parameters are labelled slots on a form; arguments are what you write into the slots. The slot order, not your handwriting, decides which is which.",
    },
    example: {
      title: "Positional matching",
      code: "def sub(a, b):\n    return a - b\n\nb = 2\na = 10\nprint(sub(b, a))  # 2 - 10 = -8",
      walkthrough: "First argument (b's value, 2) goes to parameter a; second (10) goes to parameter b.",
    },
  },
  {
    id: "return-values",
    name: "Return values",
    topic: "Functions",
    summary: "`return` hands a value back to the caller and ends the function.",
    prerequisites: ["function-definition", "parameters-arguments"],
    explanations: {
      simple: "`return` sends a value back to the code that called the function. `print` only displays text. A function without `return` gives back None.",
      stepByStep: "1) The function runs its body. 2) At `return value`, it stops and sends value back. 3) The caller can store it: `r = f()`. 4) No return statement → the result is None, even if it printed something.",
      analogy: "print is shouting a number across the room; return is handing it to the person who asked. Only the second lets them use it.",
    },
    example: {
      title: "print vs return",
      code: "def add_print(a, b):\n    print(a + b)\n\ndef add_return(a, b):\n    return a + b\n\nx = add_print(2, 3)   # shows 5, x is None\ny = add_return(2, 3)  # shows nothing, y is 5",
      walkthrough: "Both calculate 5. Only add_return gives the value back to the caller.",
    },
  },
  {
    id: "scope",
    name: "Scope",
    topic: "Functions",
    summary: "Names created inside a function are local to it.",
    prerequisites: ["function-definition", "variables", "return-values"],
    explanations: {
      simple: "Variables assigned inside a function exist only while it runs. An assignment inside a function creates a new local name, even if a global has the same name.",
      stepByStep: "1) Calling a function creates a fresh local namespace. 2) Assignments inside bind local names. 3) When the function ends, local names disappear. 4) A global of the same name is untouched unless declared `global`.",
      analogy: "Each function call is a private room with its own whiteboard. What you write there is erased when you leave, and the whiteboard in the hallway is unchanged.",
    },
    example: {
      title: "Local vs global",
      code: "x = 1\ndef f():\n    x = 2\n    y = 5\n\nf()\nprint(x)  # 1\nprint(y)  # NameError",
      walkthrough: "x = 2 inside f made a local x. The global x stays 1, and y never exists outside f.",
    },
  },
  {
    id: "function-composition",
    name: "Function composition",
    topic: "Functions",
    summary: "Using one function's returned value as another's argument.",
    prerequisites: ["return-values", "parameters-arguments"],
    explanations: {
      simple: "In `g(f(x))` the inner call f(x) runs first, and its return value becomes the argument to g.",
      stepByStep: "1) Evaluate the innermost call. 2) Replace it with its returned value. 3) Pass that value to the next function out. 4) If an inner function only prints, it returns None and the outer function receives None.",
      analogy: "An assembly line: the output of station 1 is the input to station 2. A station that only announces its result but does not pass it on breaks the line.",
    },
    example: {
      title: "Inside out",
      code: "def double(n): return n * 2\ndef inc(n): return n + 1\n\nprint(double(inc(3)))  # inc(3)=4, double(4)=8",
      walkthrough: "inc runs first (3→4), then double (4→8).",
    },
  },
];

export const misconceptions: Misconception[] = [
  { id: "m-var-alias", conceptId: "variables", name: "Variables stay linked after copying", description: "Believes `b = a` makes b follow future changes to a.", intervention: "Contrast `b = a` before and after rebinding a; trace the bindings step by step." },
  { id: "m-elif-all", conceptId: "conditionals", name: "All true branches run", description: "Believes every true elif branch executes, not just the first.", intervention: "Trace an if/elif chain showing later branches are skipped after a match." },
  { id: "m-def-runs", conceptId: "function-definition", name: "Defining a function runs it", description: "Believes the body executes at the `def` line.", intervention: "Show a def with a print inside and no call; ask what prints." },
  { id: "m-no-parens", conceptId: "function-definition", name: "Function name alone calls it", description: "Believes `f` without parentheses calls the function.", intervention: "Compare `f` and `f()`; print type(f) vs type(f())." },
  { id: "m-param-arg", conceptId: "parameters-arguments", name: "Parameter/argument terms confused", description: "Uses parameter and argument interchangeably, missing definition-vs-call distinction.", intervention: "Label a def line and a call line explicitly as parameters vs arguments." },
  { id: "m-arg-by-name", conceptId: "parameters-arguments", name: "Arguments matched by variable name", description: "Believes call-site variable names decide which parameter receives a value.", intervention: "Show positional binding with deliberately swapped variable names." },
  { id: "m-print-return", conceptId: "return-values", name: "Printing equals returning", description: "Confuses displayed output with a function's return value.", intervention: "Show print() vs return side by side; capture the result in a variable and inspect it." },
  { id: "m-return-continues", conceptId: "return-values", name: "Code after return still runs", description: "Believes statements after `return` execute.", intervention: "Trace a function with a print after return; show it never runs." },
  { id: "m-local-leak", conceptId: "scope", name: "Locals visible outside the function", description: "Believes variables created inside a function exist globally afterwards.", intervention: "Have the learner predict NameError for a local accessed outside; trace the namespace." },
  { id: "m-shadow-modifies", conceptId: "scope", name: "Assigning inside changes the global", description: "Believes `x = 2` in a function modifies a global x.", intervention: "Print id/values of x inside and outside; introduce `global` as the explicit exception." },
  { id: "m-compose-order", conceptId: "function-composition", name: "Outer function runs first", description: "Applies composed functions left-to-right instead of inside-out.", intervention: "Rewrite g(f(x)) as two steps: y = f(x); g(y)." },
  { id: "m-compose-print", conceptId: "function-composition", name: "Printed value can be passed on", description: "Believes a function that prints passes its printed value to the next function.", intervention: "Show that a print-only function returns None and the outer function receives None." },
];

let n = 0;
const q = (
  conceptId: string,
  difficulty: 1 | 2 | 3,
  prompt: string,
  code: string | undefined,
  opts: [string, string?][],
  correctIndex: number,
  explanation: string,
  hint: string,
): Question => {
  n++;
  const id = `q${n}`;
  return {
    id,
    kind: "mcq",
    answerText: opts[correctIndex][0],
    conceptId,
    difficulty,
    prompt,
    code,
    options: opts.map(([text, misconceptionId], i) => ({ id: `${id}-${i}`, text, misconceptionId })),
    correctId: `${id}-${correctIndex}`,
    explanation,
    hint,
  };
};

const free = (
  kind: "short" | "numeric",
  conceptId: string,
  difficulty: 1 | 2 | 3,
  prompt: string,
  code: string | undefined,
  spec: { accepted?: string[]; numeric?: { answer: number; tolerance?: number }; patterns?: [string, string][] },
  answerText: string,
  explanation: string,
  hint: string,
): Question => {
  n++;
  return {
    id: `q${n}`, kind, conceptId, difficulty, prompt, code, options: [], correctId: "", answerText, explanation, hint,
    accepted: spec.accepted,
    numeric: spec.numeric && { answer: spec.numeric.answer, tolerance: spec.numeric.tolerance ?? 0 },
    patterns: spec.patterns?.map(([match, misconceptionId]) => ({ match, misconceptionId })),
  };
};

export const questions: Question[] = [
  // variables
  q("variables", 1, "What does this print?", "x = 4\ny = x + 1\nprint(y)", [["4"], ["5"], ["x + 1"], ["Error"]], 1, "y is bound to x + 1 = 5.", "Evaluate the right side first."),
  q("variables", 2, "What does this print?", "a = 5\nb = a\na = 10\nprint(b)", [["10", "m-var-alias"], ["5"], ["15"], ["Error"]], 1, "`b = a` copied the value 5 at that moment; rebinding a later does not change b.", "When was b assigned, and what was a then?"),
  q("variables", 3, "After running this, what are a and b?", "a = 1\nb = 2\na = b\nb = 5", [["a=5, b=5", "m-var-alias"], ["a=2, b=5"], ["a=1, b=5"], ["a=2, b=2"]], 1, "a = b binds a to 2. Rebinding b to 5 afterwards leaves a at 2.", "Go line by line, tracking each name."),
  // conditionals
  q("conditionals", 1, "What does this print?", "x = 2\nif x > 5:\n    print('big')\nelse:\n    print('small')", [["big"], ["small"], ["big small"], ["Nothing"]], 1, "2 > 5 is False, so the else block runs.", "Is the if condition true?"),
  q("conditionals", 2, "What does this print?", "x = 5\nif x > 3:\n    print('A')\nelif x > 1:\n    print('B')", [["A"], ["B"], ["A B", "m-elif-all"], ["Nothing"]], 0, "The first true condition runs; the elif is skipped.", "How many branches can run in one if/elif chain?"),
  q("conditionals", 3, "What does this print?", "x = 7\nif x > 10:\n    print('A')\nelif x > 5:\n    print('B')\nelif x > 1:\n    print('C')\nelse:\n    print('D')", [["B"], ["B C", "m-elif-all"], ["C"], ["D"]], 0, "x > 10 is false; x > 5 is true → B prints and the chain ends.", "Stop at the first true condition."),
  // function-definition
  q("function-definition", 1, "Which keyword defines a function in Python?", undefined, [["func"], ["def"], ["function"], ["define"]], 1, "Python uses `def`.", "It is a three-letter keyword."),
  q("function-definition", 2, "What does this print?", "def hello():\n    print('hi')\n\nprint('start')", [["hi start", "m-def-runs"], ["start"], ["hi"], ["Error"]], 1, "hello is defined but never called, so 'hi' never prints.", "Is there a call to hello()?"),
  q("function-definition", 3, "What is x after this runs?", "def one():\n    return 1\n\nx = one", [["1", "m-no-parens"], ["None"], ["The function object one"], ["Error"]], 2, "Without parentheses `one` is just the function object; it is not called.", "What do the parentheses do?"),
  // parameters-arguments
  q("parameters-arguments", 1, "In `def greet(name):` the word `name` is a…", undefined, [["parameter"], ["argument", "m-param-arg"], ["return value"], ["keyword"]], 0, "Names in the definition are parameters; values passed in a call are arguments.", "Is this the definition or the call?"),
  q("parameters-arguments", 2, "In the call `greet('Sam')`, `'Sam'` is a…", undefined, [["parameter", "m-param-arg"], ["argument"], ["variable"], ["function"]], 1, "Values supplied at the call are arguments.", "Is this the definition or the call?"),
  q("parameters-arguments", 3, "What does this print?", "def sub(a, b):\n    return a - b\n\nb = 2\na = 10\nprint(sub(b, a))", [["8", "m-arg-by-name"], ["-8"], ["2"], ["Error"]], 1, "Arguments bind by position: a=2, b=10 → 2 - 10 = -8.", "Which value is first in the call?"),
  // return-values
  q("return-values", 1, "What does this print?", "def f():\n    return 3\n\nprint(f())", [["3"], ["None"], ["f"], ["Nothing"]], 0, "f returns 3 and print displays it.", "What does the call evaluate to?"),
  q("return-values", 2, "What is `result`?", "def add(a, b):\n    print(a + b)\n\nresult = add(2, 3)", [["5", "m-print-return"], ["None"], ["add"], ["Error"]], 1, "add prints 5 but has no return, so result is None.", "What does a function give back if it has no return?"),
  q("return-values", 3, "How many lines are printed?", "def f():\n    return 1\n    print('after')\n\nf()\nprint('done')", [["0"], ["1"], ["2", "m-return-continues"], ["Error"]], 1, "return ends the function; 'after' never runs, so only 'done' prints.", "What happens at the return line?"),
  // scope
  q("scope", 1, "What happens?", "def f():\n    y = 5\n\nf()\nprint(y)", [["Prints 5", "m-local-leak"], ["Prints None"], ["NameError"], ["Prints 0"]], 2, "y is local to f and does not exist outside it.", "Where was y created?"),
  q("scope", 2, "What does this print?", "x = 1\ndef f():\n    x = 2\n\nf()\nprint(x)", [["1"], ["2", "m-shadow-modifies"], ["None"], ["Error"]], 0, "x = 2 inside f creates a new local x; the global is unchanged.", "Does assignment inside a function touch the global?"),
  q("scope", 3, "What does this print?", "x = 10\ndef f():\n    x = 20\n    return x\n\nr = f()\nprint(x, r)", [["10 20"], ["20 20", "m-shadow-modifies"], ["10 10"], ["20 10"]], 0, "Global x stays 10; r receives the local x (20).", "Track local x and global x separately."),
  // function-composition
  q("function-composition", 1, "What does this print?", "def double(n): return n * 2\ndef inc(n): return n + 1\nprint(double(inc(3)))", [["8"], ["7", "m-compose-order"], ["6"], ["5"]], 0, "inc(3)=4 runs first, then double(4)=8.", "Which call is innermost?"),
  q("function-composition", 2, "What does this print?", "def double(n): return n * 2\ndef inc(n): return n + 1\nprint(inc(double(3)))", [["7"], ["8", "m-compose-order"], ["6"], ["4"]], 0, "double(3)=6 first, then inc(6)=7.", "Work from the inside out."),
  q("function-composition", 3, "What happens?", "def inc(n):\n    print(n + 1)\ndef double(n):\n    return n * 2\n\nprint(double(inc(3)))", [["Prints 4 then 8", "m-compose-print"], ["Prints 4 then raises TypeError"], ["Prints 8"], ["Prints 4"]], 1, "inc prints 4 but returns None; double(None) raises TypeError (None * 2).", "What does inc(3) evaluate to?"),

  // ---- Constructed-response items (graded deterministically; wrong-answer patterns map to misconceptions)
  free("numeric", "variables", 2, "What number does this print?", "a = 5\nb = a\na = 10\nprint(b + a)", { numeric: { answer: 15 }, patterns: [["^20$", "m-var-alias"]] }, "15", "b stays 5 and a is 10, so b + a = 15.", "What value does b hold after a is rebound?"),
  free("numeric", "conditionals", 3, "What number does this print?", "x = 5\ny = 0\nif x > 3:\n    y = y + 1\nelif x > 1:\n    y = y + 10\nprint(y)", { numeric: { answer: 1 }, patterns: [["^11$", "m-elif-all"]] }, "1", "Only the first true branch runs, so y = 1.", "Can both branches run?"),
  free("numeric", "function-definition", 2, "How many times is 'hi' printed when this code runs? (enter a number)", "def hello():\n    print('hi')", { numeric: { answer: 0 }, patterns: [["^1$", "m-def-runs"]] }, "0", "hello is defined but never called, so nothing is printed.", "Is the function ever called?"),
  free("short", "parameters-arguments", 2, "In `def area(w, h):`, what is the technical name for `w` and `h`? (one word)", undefined, { accepted: ["parameter", "parameters"], patterns: [["^arguments?$", "m-param-arg"]] }, "parameters", "Names in the function definition are parameters; the values passed in a call are arguments.", "Is this a definition or a call?"),
  free("short", "return-values", 2, "What is the value of `result`? (one word or value)", "def add(a, b):\n    print(a + b)\n\nresult = add(2, 3)", { accepted: ["none"], patterns: [["^5$", "m-print-return"]] }, "None", "add has no return statement, so result is None even though 5 was printed.", "What does a function without return give back?"),
  free("numeric", "scope", 3, "What number does this print?", "x = 10\ndef f():\n    x = 20\n\nf()\nprint(x + 1)", { numeric: { answer: 11 }, patterns: [["^21$", "m-shadow-modifies"]] }, "11", "The x inside f is local; the global x is still 10, so x + 1 = 11.", "Does f change the global x?"),
  free("numeric", "function-composition", 3, "What number does this print?", "def double(n): return n * 2\ndef inc(n): return n + 1\nprint(inc(double(inc(1))))", { numeric: { answer: 5 } }, "5", "inc(1)=2, double(2)=4, inc(4)=5 — innermost first.", "Work from the inside out."),
];

export const conceptById = (id: string) => concepts.find((c) => c.id === id)!;
export const questionById = (id: string) => questions.find((x) => x.id === id)!;
export const misconceptionById = (id: string) => misconceptions.find((m) => m.id === id)!;

/** Concepts in prerequisite-respecting order. */
export function topoOrder(): Concept[] {
  const seen = new Set<string>();
  const out: Concept[] = [];
  const visit = (c: Concept) => {
    if (seen.has(c.id)) return;
    seen.add(c.id);
    c.prerequisites.forEach((p) => visit(conceptById(p)));
    out.push(c);
  };
  concepts.forEach(visit);
  return out;
}
