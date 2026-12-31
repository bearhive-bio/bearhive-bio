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

  /* ---------- 班級資料 ----------
   * 與測驗分開儲存，供「班級資料」頁管理，並可被掃描閱卷等頁面匯入使用。
   * 資料形狀同樣預留 schemaVersion / ownerId，未來可接雲端帳號同步。
   */
  var CLASS_KEY = "eel.quizHelper.classes.v1";

  function loadClasses() {
    var raw = null;
    try { raw = localStorage.getItem(CLASS_KEY); } catch (e) { raw = null; }
    if (!raw) return { schemaVersion: SCHEMA_VERSION, ownerId: currentOwnerId(), classes: [] };
    try {
      var data = JSON.parse(raw);
      if (!data || typeof data !== "object") throw new Error("bad");
      if (!Array.isArray(data.classes)) data.classes = [];
      if (!data.schemaVersion) data.schemaVersion = SCHEMA_VERSION;
      if (!data.ownerId) data.ownerId = currentOwnerId();
      return data;
    } catch (e) {
      return { schemaVersion: SCHEMA_VERSION, ownerId: currentOwnerId(), classes: [] };
    }
  }

  function saveClasses(store) {
    store.schemaVersion = SCHEMA_VERSION;
    store.ownerId = store.ownerId || currentOwnerId();
    try { localStorage.setItem(CLASS_KEY, JSON.stringify(store)); return true; }
    catch (e) { return false; }
  }

  function getClass(id) {
    var store = loadClasses();
    return store.classes.filter(function (c) { return c.id === id; })[0] || null;
  }

  function saveClass(cls) {
    var store = loadClasses();
    cls.updatedAt = nowISO();
    var found = false;
    store.classes = store.classes.map(function (c) {
      if (c.id === cls.id) { found = true; return cls; }
      return c;
    });
    if (!found) store.classes.push(cls);
    return saveClasses(store);
  }

  function deleteClass(id) {
    var store = loadClasses();
    store.classes = store.classes.filter(function (c) { return c.id !== id; });
    return saveClasses(store);
  }

  function classStudentCount(cls) { return (cls && cls.students) ? cls.students.length : 0; }

  // 依座號（數字）排序的學生清單
  function classStudents(cls) {
    var arr = (cls && cls.students) ? cls.students.slice() : [];
    arr.sort(function (a, b) {
      var sa = parseInt(a.seat, 10), sb = parseInt(b.seat, 10);
      if (!isNaN(sa) && !isNaN(sb) && sa !== sb) return sa - sb;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
    return arr;
  }

  // 把某班學生匯入某場測驗（同座號或同姓名視為同一人，更新其座號／姓名）
  function importClassStudents(quiz, cls) {
    var r = ensureResponses(quiz);
    var list = classStudents(cls);
    var added = 0, updated = 0;
    list.forEach(function (cs) {
      var existing = Object.keys(r).map(function (k) { return r[k]; }).filter(function (s) {
        return (cs.seat && s.seat === cs.seat) || (cs.name && s.name === cs.name);
      })[0];
      if (existing) {
        existing.seat = cs.seat || existing.seat;
        existing.name = cs.name || existing.name;
        existing.updatedAt = nowISO();
        updated++;
      } else {
        var id = "s_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
        r[id] = { id: id, name: cs.name || "", seat: cs.seat || "", answers: {}, updatedAt: nowISO() };
        added++;
      }
    });
    return { added: added, updated: updated };
  }

  /* ---------- CSV 工具（匯出／匯入備份用） ---------- */
  function csvCell(v) {
    var s = (v == null) ? "" : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvLine(arr) {
    return arr.map(csvCell).join(",");
  }

  // 解析 CSV 文字為二維陣列（支援引號、逗號、換行、BOM）
  function parseCSV(text) {
    var s = String(text == null ? "" : text);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    var rows = [], row = [], cell = "", inQ = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQ) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQ = false;
        } else cell += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ",") {
        row.push(cell); cell = "";
      } else if (ch === "\r") {
        if (s[i + 1] === "\n") i++;
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else if (ch === "\n") {
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
  }

  /* ---------- 班級名單 CSV 匯入（接受老師自製的各種欄位） ----------
   * 回傳 { classes: [{ name, grade, note, students: [{seat, name}] }], warnings: [] }
   * 支援：
   *  - 分隔符：逗號、Tab、分號（自動偵測）
   *  - 標題列欄位別名（不分大小寫、可含空白）：
   *      座號：座號 / 學號 / 號碼 / 編號 / 序號 / seat / no / number / id
   *      姓名：姓名 / 名字 / 學生姓名 / 學生 / name / student
   *      班級：班級 / 班級名稱 / 班別 / 班 / class / classname
   *      年級：年級 / grade
   *      備註：備註 / 說明 / note / remark
   *  - 沒有標題列時：第一欄視為座號、第二欄視為姓名（若只有一欄且為數字→座號，否則→姓名）
   *  - 同一檔案含多個班級（有「班級」欄且值不同）會拆成多個班級
   *  - 沒有「班級」欄時，使用傳入的 defaultClassName（通常是檔名）
   */
  function normHeader(h) {
    return String(h == null ? "" : h).replace(/^\uFEFF/, "").trim().toLowerCase().replace(/\s+/g, "");
  }

  var ROSTER_ALIASES = {
    seat: ["座號", "學號", "號碼", "編號", "序號", "seat", "no", "number", "id", "座號/學號"],
    name: ["姓名", "名字", "學生姓名", "學生", "name", "student", "studentname"],
    cls: ["班級", "班級名稱", "班別", "班", "class", "classname", "班級名"],
    grade: ["年級", "grade"],
    note: ["備註", "說明", "note", "remark", "memo"]
  };

  function detectDelimiter(text) {
    var firstLine = String(text || "").split(/\r?\n/).filter(function (l) { return l.trim() !== ""; })[0] || "";
    var counts = { ",": 0, "\t": 0, ";": 0 };
    var inQ = false;
    for (var i = 0; i < firstLine.length; i++) {
      var ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && counts[ch] != null) counts[ch]++;
    }
    var best = ",", bestN = 0;
    Object.keys(counts).forEach(function (k) { if (counts[k] > bestN) { bestN = counts[k]; best = k; } });
    return best;
  }

  function splitDelimited(text, delim) {
    // 以指定分隔符解析（支援引號與換行）
    var s = String(text == null ? "" : text);
    if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
    var rows = [], row = [], cell = "", inQ = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQ) {
        if (ch === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQ = false;
        } else cell += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === delim) {
        row.push(cell); cell = "";
      } else if (ch === "\r") {
        if (s[i + 1] === "\n") i++;
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else if (ch === "\n") {
        row.push(cell); cell = ""; rows.push(row); row = [];
      } else cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ""; });
    });
  }

  function matchAlias(headerCell) {
    var h = normHeader(headerCell);
    if (!h) return null;
    var keys = Object.keys(ROSTER_ALIASES);
    for (var i = 0; i < keys.length; i++) {
      var list = ROSTER_ALIASES[keys[i]];
      for (var j = 0; j < list.length; j++) {
        if (h === normHeader(list[j])) return keys[i];
      }
    }
    // 部分包含（例如「學生姓名(必填)」）
    for (var k = 0; k < keys.length; k++) {
      var l2 = ROSTER_ALIASES[keys[k]];
      for (var m = 0; m < l2.length; m++) {
        var a = normHeader(l2[m]);
        if (a.length >= 2 && h.indexOf(a) !== -1) return keys[k];
      }
    }
    return null;
  }

  function parseRosterCSV(text, defaultClassName) {
    var warnings = [];
    var raw = String(text == null ? "" : text);
    if (raw.charCodeAt(0) === 0xFEFF) raw = raw.slice(1);
    var delim = detectDelimiter(raw);
    var rows = splitDelimited(raw, delim);
    if (rows.length === 0) return { classes: [], warnings: ["檔案是空的。"] };

    // 判斷第一列是否為標題列
    var first = rows[0];
    var map = { seat: -1, name: -1, cls: -1, grade: -1, note: -1 };
    var matched = 0;
    first.forEach(function (h, i) {
      var key = matchAlias(h);
      if (key && map[key] === -1) { map[key] = i; matched++; }
    });
    var hasHeader = matched > 0;
    var dataRows = hasHeader ? rows.slice(1) : rows;

    if (!hasHeader) {
      // 無標題列：第一欄座號、第二欄姓名
      map.seat = 0;
      map.name = first.length > 1 ? 1 : -1;
      if (first.length === 1) {
        // 單欄：數字視為座號，否則姓名
        map.seat = -1; map.name = 0;
      }
      warnings.push("未偵測到標題列，已以「第一欄＝座號、第二欄＝姓名」方式讀取。");
    } else if (map.name === -1 && map.seat === -1) {
      return { classes: [], warnings: ["找不到「座號」或「姓名」欄位。"] };
    }

    function cell(row, i) {
      if (i < 0 || row[i] == null) return "";
      return String(row[i]).trim();
    }

    var groups = {}, order = [];
    dataRows.forEach(function (row) {
      var seat = cell(row, map.seat);
      var name = cell(row, map.name);
      var clsName = cell(row, map.cls);
      var grade = cell(row, map.grade);
      var note = cell(row, map.note);
      if (!seat && !name) return;
      // 單欄模式：數字→座號，其餘→姓名
      if (map.seat === -1 && map.name >= 0) {
        if (/^\d+$/.test(name)) { seat = name; name = ""; }
      }
      var key = clsName || (defaultClassName || "匯入的班級");
      if (!groups[key]) {
        groups[key] = { name: key, grade: grade, note: note, students: [] };
        order.push(key);
      }
      if (!groups[key].grade && grade) groups[key].grade = grade;
      if (!groups[key].note && note) groups[key].note = note;
      groups[key].students.push({ seat: seat, name: name });
    });

    var classes = order.map(function (k) { return groups[k]; });
    if (classes.length === 0) warnings.push("檔案中沒有可讀取的學生資料。");
    return { classes: classes, warnings: warnings };
  }

  function csvBlob(text) {
    return new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" });
  }

  function downloadText(filename, text) {
    var url = URL.createObjectURL(csvBlob(text));
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
    CLASS_KEY: CLASS_KEY,
    loadClasses: loadClasses,
    saveClasses: saveClasses,
    getClass: getClass,
    saveClass: saveClass,
    deleteClass: deleteClass,
    classStudentCount: classStudentCount,
    classStudents: classStudents,
    importClassStudents: importClassStudents,
    esc: esc,
    csvCell: csvCell,
    csvLine: csvLine,
    parseCSV: parseCSV,
    parseRosterCSV: parseRosterCSV,
    csvBlob: csvBlob,
    downloadText: downloadText,
    queryParam: queryParam,
    nowISO: nowISO,
    uid: uid
  };
})(window);
