// --- CONFIG ---
const QUIZ_LENGTH = 5; // per quiz questions
const QUESTIONS_JSON_PATH = "questions.json";
const STORAGE_KEY = "mcq_lab_leaderboard_v1";

// --- STATE ---
let QUESTION_BANK = [];
let quizState = {
  playerName: "",
  category: "all",
  questions: [],
  currentIndex: 0,
  selectedOptions: [],
  score: 0,
  finished: false
};
let leaderboard = [];

// --- DOM ---
const playerNameInput = document.getElementById("playerNameInput");
const categorySelect = document.getElementById("categorySelect");
const quizStatusBadge = document.getElementById("quizStatusBadge");

const startQuizBtn = document.getElementById("startQuizBtn");
const resetQuizBtn = document.getElementById("resetQuizBtn");
const prevQuestionBtn = document.getElementById("prevQuestionBtn");
const nextQuestionBtn = document.getElementById("nextQuestionBtn");
const submitQuizBtn = document.getElementById("submitQuizBtn");

const questionContainer = document.getElementById("questionContainer");
const questionCategoryLabel = document.getElementById("questionCategoryLabel");
const questionProgressLabel = document.getElementById("questionProgressLabel");
const questionText = document.getElementById("questionText");
const optionsList = document.getElementById("optionsList");
const selectedOptionLabel = document.getElementById("selectedOptionLabel");
const currentScoreLabel = document.getElementById("currentScoreLabel");
const feedbackBox = document.getElementById("feedbackBox");
const quizSummary = document.getElementById("quizSummary");

const leaderCategoryFilter = document.getElementById("leaderCategoryFilter");
const clearLeaderboardBtn = document.getElementById("clearLeaderboardBtn");
const leaderboardBody = document.getElementById("leaderboardBody");

// --- Utility ---
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatTimestamp(ts) {
  const d = new Date(ts);
  return d.toLocaleString();
}

function getScoreBadgeClass(percentage) {
  if (percentage >= 80) return "good";
  if (percentage >= 50) return "mid";
  return "low";
}

// --- Load Questions from JSON ---
async function loadQuestions() {
  try {
    const res = await fetch(QUESTIONS_JSON_PATH);
    if (!res.ok) throw new Error("Failed to load questions.json");
    const raw = await res.json();

    QUESTION_BANK = raw.map(q => {
      const correctMap = { A: 0, B: 1, C: 2, D: 3 };
      return {
        id: q.id,
        category: q.category || "Uncategorized",
        topic: q.topic || "",
        difficulty: q.difficulty || "NA",
        question: q.question,
        options: [q.option_a, q.option_b, q.option_c, q.option_d],
        correctIndex: correctMap[q.correct_option] ?? 0,
        explanation: q.explanation || "",
        tags: q.tags || ""
      };
    });

    buildCategoryDropdowns();
    quizStatusBadge.textContent = "Ready";
  } catch (err) {
    console.error(err);
    quizStatusBadge.textContent = "Error loading questions.json";
    alert("Unable to load questions.json. Please check file path and JSON format.");
  }
}

function buildCategoryDropdowns() {
  const categories = Array.from(
    new Set(QUESTION_BANK.map(q => q.category || "Uncategorized"))
  ).sort();

  // Quiz category select
  categorySelect.innerHTML = "";
  const optAll = document.createElement("option");
  optAll.value = "all";
  optAll.textContent = "All Categories (Mixed)";
  categorySelect.appendChild(optAll);

  categories.forEach(cat => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    categorySelect.appendChild(opt);
  });

  // Leaderboard filter
  leaderCategoryFilter.innerHTML = "";
  const optAll2 = document.createElement("option");
  optAll2.value = "all";
  optAll2.textContent = "All Categories";
  leaderCategoryFilter.appendChild(optAll2);

  categories.forEach(cat => {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    leaderCategoryFilter.appendChild(opt);
  });
}

// --- Quiz Logic ---
function buildQuestionSet(category) {
  let pool = QUESTION_BANK;
  if (category !== "all") {
    pool = pool.filter(q => q.category === category);
  }
  if (pool.length === 0) return [];
  const shuffled = shuffleArray(pool);
  return shuffled.slice(0, Math.min(QUIZ_LENGTH, shuffled.length));
}

function startNewQuiz() {
  if (!QUESTION_BANK.length) {
    alert("Question bank not loaded yet.");
    return;
  }

  const name = playerNameInput.value.trim() || "Anonymous";
  const category = categorySelect.value || "all";

  const qs = buildQuestionSet(category);
  if (!qs.length) {
    alert("No questions available for this category.");
    return;
  }

  quizState.playerName = name;
  quizState.category = category;
  quizState.questions = qs;
  quizState.currentIndex = 0;
  quizState.selectedOptions = new Array(qs.length).fill(null);
  quizState.score = 0;
  quizState.finished = false;

  quizStatusBadge.textContent = "Quiz in progress";
  quizStatusBadge.style.background = "rgba(22,163,74,0.15)";
  quizStatusBadge.style.borderColor = "#22c55e";

  quizSummary.classList.add("hidden");
  feedbackBox.classList.add("hidden");
  feedbackBox.textContent = "";
  selectedOptionLabel.textContent = "None";
  currentScoreLabel.textContent = "0";

  questionContainer.classList.remove("hidden");
  renderCurrentQuestion();
}

function renderCurrentQuestion() {
  const idx = quizState.currentIndex;
  const q = quizState.questions[idx];
  if (!q) return;

  questionCategoryLabel.textContent = "Category: " + q.category;
  questionProgressLabel.textContent =
    "Question " + (idx + 1) + " / " + quizState.questions.length;
  questionText.textContent = q.question;

  optionsList.innerHTML = "";
  q.options.forEach((opt, i) => {
    const li = document.createElement("li");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "mcq-option";
    input.value = i;

    if (quizState.selectedOptions[idx] === i) {
      input.checked = true;
    }

    input.addEventListener("change", () => {
      quizState.selectedOptions[idx] = i;
      selectedOptionLabel.textContent = String.fromCharCode(65 + i) + ")";
      feedbackBox.classList.add("hidden");
    });

    const label = document.createElement("span");
    label.textContent = opt;

    li.appendChild(input);
    li.appendChild(label);
    li.addEventListener("click", e => {
      if (e.target.tagName.toLowerCase() !== "input") {
        input.checked = true;
        input.dispatchEvent(new Event("change"));
      }
    });

    optionsList.appendChild(li);
  });

  if (quizState.selectedOptions[idx] === null) {
    selectedOptionLabel.textContent = "None";
  } else {
    const i = quizState.selectedOptions[idx];
    selectedOptionLabel.textContent = String.fromCharCode(65 + i) + ")";
  }

  feedbackBox.classList.add("hidden");
}

function moveQuestion(delta) {
  const newIndex = quizState.currentIndex + delta;
  if (newIndex < 0 || newIndex >= quizState.questions.length) return;
  quizState.currentIndex = newIndex;
  renderCurrentQuestion();
}

function showInstantFeedback() {
  const idx = quizState.currentIndex;
  const q = quizState.questions[idx];
  const sel = quizState.selectedOptions[idx];

  if (sel === null || sel === undefined) {
    feedbackBox.classList.remove("correct", "wrong");
    feedbackBox.classList.remove("hidden");
    feedbackBox.textContent = "No option selected. Please choose an answer.";
    return;
  }

  const isCorrect = sel === q.correctIndex;
  feedbackBox.classList.remove("hidden");
  feedbackBox.classList.remove("correct", "wrong");

  if (isCorrect) {
    feedbackBox.classList.add("correct");
    feedbackBox.textContent = "Correct. " + (q.explanation || "");
  } else {
    feedbackBox.classList.add("wrong");
    const correctText =
      "Correct answer: " +
      String.fromCharCode(65 + q.correctIndex) +
      ") " +
      q.options[q.correctIndex] +
      ". ";
    feedbackBox.textContent = correctText + (q.explanation || "");
  }
}

function evaluateQuiz() {
  let score = 0;
  const total = quizState.questions.length;

  quizState.questions.forEach((q, i) => {
    if (quizState.selectedOptions[i] === q.correctIndex) {
      score += 1;
    }
  });

  quizState.score = score;
  quizState.finished = true;

  const percentage = total ? Math.round((score / total) * 100) : 0;
  currentScoreLabel.textContent = String(score);

  quizStatusBadge.textContent = "Quiz finished";
  quizStatusBadge.style.background = "rgba(59,130,246,0.15)";
  quizStatusBadge.style.borderColor = "#3b82f6";

  quizSummary.classList.remove("hidden");
  quizSummary.classList.remove("correct", "wrong");
  const cls = percentage >= 60 ? "correct" : "wrong";
  quizSummary.classList.add(cls);
  quizSummary.innerHTML =
    "<strong>Summary:</strong> " +
    quizState.playerName +
    " scored <strong>" +
    score +
    "/" +
    total +
    "</strong> (" +
    percentage +
    "%) in <strong>" +
    (quizState.category === "all" ? "Mixed" : quizState.category) +
    "</strong>.";

  saveResultToLeaderboard(score, total, percentage);
  renderLeaderboard();
}

// --- Leaderboard ---
function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    leaderboard = raw ? JSON.parse(raw) : [];
  } catch (e) {
    leaderboard = [];
  }
}

function saveLeaderboard() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leaderboard));
}

function saveResultToLeaderboard(score, total, percentage) {
  const entry = {
    name: quizState.playerName || "Anonymous",
    category: quizState.category === "all" ? "Mixed" : quizState.category,
    score,
    total,
    percentage,
    timestamp: Date.now()
  };

  leaderboard.push(entry);
  leaderboard.sort((a, b) => {
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    return b.timestamp - a.timestamp;
  });

  if (leaderboard.length > 50) {
    leaderboard = leaderboard.slice(0, 50);
  }

  saveLeaderboard();
}

function renderLeaderboard() {
  leaderboardBody.innerHTML = "";
  const filterCategory = leaderCategoryFilter.value || "all";

  const filtered = leaderboard.filter(e => {
    if (filterCategory === "all") return true;
    return e.category === filterCategory;
  });

  if (filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 7;
    td.textContent = "No attempts recorded yet.";
    tr.appendChild(td);
    leaderboardBody.appendChild(tr);
    return;
  }

  filtered.forEach((entry, index) => {
    const tr = document.createElement("tr");

    const tdRank = document.createElement("td");
    tdRank.textContent = index + 1;

    const tdName = document.createElement("td");
    tdName.textContent = entry.name;

    const tdCategory = document.createElement("td");
    tdCategory.textContent = entry.category;

    const tdScore = document.createElement("td");
    const percClass = getScoreBadgeClass(entry.percentage);
    const spanScore = document.createElement("span");
    spanScore.className = "score-badge " + percClass;
    spanScore.textContent = entry.score + "/" + entry.total;
    tdScore.appendChild(spanScore);

    const tdTotal = document.createElement("td");
    tdTotal.textContent = entry.total;

    const tdPerc = document.createElement("td");
    tdPerc.textContent = entry.percentage + "%";

    const tdTime = document.createElement("td");
    tdTime.textContent = formatTimestamp(entry.timestamp);

    tr.appendChild(tdRank);
    tr.appendChild(tdName);
    tr.appendChild(tdCategory);
    tr.appendChild(tdScore);
    tr.appendChild(tdTotal);
    tr.appendChild(tdPerc);
    tr.appendChild(tdTime);

    leaderboardBody.appendChild(tr);
  });
}

function clearLeaderboard() {
  if (!confirm("Clear all leaderboard entries from this browser?")) return;
  leaderboard = [];
  saveLeaderboard();
  renderLeaderboard();
}

// --- Events ---
startQuizBtn.addEventListener("click", () => {
  startNewQuiz();
});

resetQuizBtn.addEventListener("click", () => {
  if (!quizState.questions.length) return;
  quizState.selectedOptions = new Array(quizState.questions.length).fill(null);
  quizState.currentIndex = 0;
  quizState.score = 0;
  quizState.finished = false;
  currentScoreLabel.textContent = "0";
  selectedOptionLabel.textContent = "None";
  feedbackBox.classList.add("hidden");
  quizSummary.classList.add("hidden");
  quizStatusBadge.textContent = "Quiz reset";
  renderCurrentQuestion();
});

prevQuestionBtn.addEventListener("click", () => {
  moveQuestion(-1);
});

nextQuestionBtn.addEventListener("click", () => {
  showInstantFeedback();
  moveQuestion(1);
});

submitQuizBtn.addEventListener("click", () => {
  if (!quizState.questions.length) return;
  evaluateQuiz();
});

leaderCategoryFilter.addEventListener("change", () => {
  renderLeaderboard();
});

clearLeaderboardBtn.addEventListener("click", () => {
  clearLeaderboard();
});

// --- Init ---
loadLeaderboard();
renderLeaderboard();
loadQuestions();
