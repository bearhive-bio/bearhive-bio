/* =========================================================
 * 隨堂考小幫手 — 共用資料層與計分邏輯
 * 與 quiz-info.html 使用同一個 localStorage key，
 * 因此測驗資訊頁建立的測驗，四個功能頁都讀得到。
 * ======================================================= */
(function (global) {
  "use strict";

  var STORAGE_KEY = "eel.quizHelper.quizzes.v1";
  var SCHEMA_VERSION = 1;

  function currentOwnerId() { return "local-device"; }
  function nowISO() { return new Date().toISOString(); }
  function uid() {
    return "q_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function loadStore() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (!raw) return { schemaVersion: SCHEMA_VERSION, ownerId: currentOwnerId(), quizzes: [] };
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") throw new Error("bad");
      if (!Array.isArray(data.quizzes)) data.quizzes = [];
      if (!data.schemaVersion) data.schemaVersion = SCHEMA_VERSION;
      if (!data.ownerId) data.ownerId = currentOwnerId();
      return data;
    } catch (e) {
      return { schemaVersion: SCHEMA_VERSION, ownerId: currentOwnerId(), quizzes: [] };
    }
  }

  function saveStore(store) {
    store.schemaVersion = SCHEMA_VERSION;
    store.ownerId = store.ownerId || currentOwnerId();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); return true; }
    catch (e) { return false; }
  }

  function getQuiz(id) {
    var store = loadStore();
    return store.quizzes.filter(function (q) { return q.id === id; })[0] || null;
  }

  function saveQuiz(quiz) {
    var store = loadStore();
    quiz.updatedAt = nowISO();
    var found = false;
    store.quizzes = store.quizzes.map(function (q) {
      if (q.id === quiz.id) { found = true; return quiz; }
      return q;
    });
    if (!found) store.quizzes.push(quiz);
    return saveStore(store);
  }

  /* ---------- 題號範圍 ---------- */
  function parseRange(str) {
    var nums = [];
    if (!str) return nums;
    var parts = String(str).split(/[,，]/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p) continue;
      var m = p.match(/^(\d+)\s*[-~–]\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) { var t = a; a = b; b = t; }
        for (var n = a; n <= b; n++) nums.push(n);
      } else if (/^\d+$/.test(p)) {
        nums.push(parseInt(p, 10));
      }
    }
    var seen = {}, out = [];
    for (var k = 0; k < nums.length; k++) {
      if (!seen[nums[k]]) { seen[nums[k]] = 1; out.push(nums[k]); }
    }
    out.sort(function (x, y) { return x - y; });
    return out;
  }

  function partQuestionCount(part) { return parseRange(part.range).length; }

  function partScore(part) {
    var count = partQuestionCount(part);
    var per = parseFloat(part.perScore);
    if (isNaN(per)) per = 0;
    return count * per;
  }

  function quizTotal(quiz) {
    var sum = 0;
    (quiz.parts || []).forEach(function (p) { sum += partScore(p); });
    return Math.round(sum * 100) / 100;
  }

  /* ---------- 題目清單 ---------- */
  // 回傳 [{ qno, partId, partIndex, partName, type, perScore, scoring, penalty, answer, special }]
  function questionList(quiz) {
    var out = [];
    (quiz.parts || []).forEach(function (part, idx) {
      parseRange(part.range).forEach(function (n) {
        out.push({
          qno: n,
          partId: part.id,
          partIndex: idx,
          partName: part.name || ("大題 " + (idx + 1)),
          type: part.type || "單選題",
          perScore: parseFloat(part.perScore) || 0,
          scoring: part.scoring || "每題配分",
          penalty: parseFloat(part.penalty) || 0,
          answer: (part.answers && part.answers[String(n)]) || "",
          special: (part.specials && part.specials[String(n)]) || null
        });
      });
    });
    out.sort(function (a, b) { return a.qno - b.qno; });
    return out;
  }

  function normalizeAnswer(s) {
    return String(s == null ? "" : s).toUpperCase().replace(/[^A-E]/g, "").split("").sort().join("");
  }

  /* ---------- 計分 ----------
   * 規則（與頁面上的說明一致）：
   *  - 送分：該題全體給單題分數（未作答也給）。
   *  - 開放給對：該題有作答即給單題分數。
   *  - 答對：得單題分數。
   *  - 答錯：每題配分／全對才給分 → 0 分；
   *          倒扣 → 扣「答錯扣分」，該大題最低 0 分。
   *  - 未作答：0 分。
   *  - 複選題以「答案字母集合完全相同」判定答對。
   */
  function gradeQuestion(q, studentAnswer) {
    var ans = normalizeAnswer(studentAnswer);
    var per = q.perScore;
    if (q.special && q.special.mode === "送分") {
      return { score: per, status: "送分", correct: true };
    }
    if (q.special && q.special.mode === "開放給對") {
      if (ans) return { score: per, status: "開放給對", correct: true };
      return { score: 0, status: "未作答", correct: false };
    }
    if (!ans) return { score: 0, status: "未作答", correct: false };
    if (ans === normalizeAnswer(q.answer)) return { score: per, status: "正確", correct: true };
    if (q.scoring === "倒扣") return { score: -q.penalty, status: "答錯（倒扣）", correct: false };
    return { score: 0, status: "答錯", correct: false };
  }

  // 回傳 { total, maxTotal, details: [{qno, answer, correctAnswer, score, status, ...}], partTotals: {...} }
  function gradeStudent(quiz, answers) {
    var qs = questionList(quiz);
    var details = [];
    var partRaw = {};
    var partMax = {};
    qs.forEach(function (q) {
      var r = gradeQuestion(q, answers ? answers[String(q.qno)] : "");
      details.push({
        qno: q.qno,
        partId: q.partId,
        partIndex: q.partIndex,
        partName: q.partName,
        type: q.type,
        perScore: q.perScore,
        scoring: q.scoring,
        answer: normalizeAnswer(answers ? answers[String(q.qno)] : ""),
        correctAnswer: q.answer,
        special: q.special,
        score: r.score,
        status: r.status,
        correct: r.correct
      });
      partRaw[q.partId] = (partRaw[q.partId] || 0) + r.score;
      partMax[q.partId] = (partMax[q.partId] || 0) + q.perScore;
    });
    // 倒扣大題最低 0 分
    var total = 0;
    var partTotals = {};
    (quiz.parts || []).forEach(function (p) {
      var raw = partRaw[p.id] || 0;
      var floored = p.scoring === "倒扣" ? Math.max(0, raw) : raw;
      partTotals[p.id] = Math.round(floored * 100) / 100;
      total += floored;
    });
    return {
      total: Math.round(total * 100) / 100,
      maxTotal: quizTotal(quiz),
      details: details,
      partTotals: partTotals
    };
  }

  /* ---------- 作答資料（學生） ---------- */
  // quiz.responses = { [studentId]: { id, name, seat, answers: { "1": "A" }, updatedAt } }
  function ensureResponses(quiz) {
    if (!quiz.responses || typeof quiz.responses !== "object") quiz.responses = {};
    return quiz.responses;
  }

  function studentList(quiz) {
    var r = ensureResponses(quiz);
    return Object.keys(r).map(function (k) { return r[k]; })
      .sort(function (a, b) {
        var sa = parseInt(a.seat, 10), sb = parseInt(b.seat, 10);
        if (!isNaN(sa) && !isNaN(sb) && sa !== sb) return sa - sb;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
  }

  function addStudent(quiz, name, seat) {
    var r = ensureResponses(quiz);
    var id = "s_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    r[id] = { id: id, name: name || ("學生 " + (Object.keys(r).length + 1)), seat: seat || "", answers: {}, updatedAt: nowISO() };
    return r[id];
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function queryParam(name) {
    var m = new RegExp("[?&]" + name + "=([^&]*)").exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
  }

  global.QuizStore = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    loadStore: loadStore,
    saveStore: saveStore,
    getQuiz: getQuiz,
    saveQuiz: saveQuiz,
    parseRange: parseRange,
    partQuestionCount: partQuestionCount,
    partScore: partScore,
    quizTotal: quizTotal,
    questionList: questionList,
    normalizeAnswer: normalizeAnswer,
    gradeQuestion: gradeQuestion,
    gradeStudent: gradeStudent,
    ensureResponses: ensureResponses,
    studentList: studentList,
    addStudent: addStudent,
    esc: esc,
    queryParam: queryParam,
    nowISO: nowISO,
    uid: uid
  };
})(window);
