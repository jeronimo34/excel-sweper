(() => {
  const columns = 10;
  const rows = 13;
  const trapCount = 9;
  const heartCount = 9;
  const enemyTypes = [
    { name: "田中", level: 1, count: 7 },
    { name: "鈴木", level: 2, count: 5 },
    { name: "高橋", level: 3, count: 6 },
    { name: "山本", level: 4, count: 4 },
    { name: "渡辺", level: 5, count: 5 },
    { name: "中村", level: 6, count: 2 },
    { name: "小林", level: 7, count: 2 },
    { name: "加藤", level: 8, count: 4 },
    { name: "吉田", level: 9, count: 1 },
    { name: "山田", level: 10, count: 1 },
    { name: "井上", level: 5, count: 3 },
    { name: "木村", level: 1, count: 1 },
    { name: "清水", level: 11, count: 1 },
  ];
  const bossName = "黒田";
  const bossLevel = 13;
  const trapLevel = 100;
  const earlyLevels = [
    { maxHp: 5, experience: 4 },
    { maxHp: 6, experience: 7 },
    { maxHp: 6, experience: 9 },
    { maxHp: 7, experience: 9 },
    { maxHp: 7, experience: 10 },
  ];
  const boardElement = document.querySelector("#board");
  const statusElement = document.querySelector("#status");
  const timerElement = document.querySelector("#timer");
  const flagsElement = document.querySelector("#flags");
  const bestElement = document.querySelector("#best-time");
  const nameBox = document.querySelector("#name-box");
  const formulaBox = document.querySelector("#formula-box");
  const gameView = document.querySelector("#game-view");
  const workView = document.querySelector("#work-view");
  const guideView = document.querySelector("#guide-view");
  const disguiseButton = document.querySelector("#disguise-button");
  const gameSheetButton = document.querySelector("#game-sheet");
  const guideSheetButton = document.querySelector("#guide-sheet");
  const heroButton = document.querySelector("#hero-levelup");
  const healthElement = document.querySelector("#health");
  const experienceElement = document.querySelector("#experience");
  const battleLogElement = document.querySelector("#battle-log");
  const flagModeButton = document.querySelector("#flag-mode");

  let cells;
  let player;
  let started;
  let finished;
  let masked = false;
  let flagMode = false;
  let seconds = 0;
  let timerId;

  const indexOf = (row, column) => row * columns + column;
  const neighbors = (row, column) => {
    const result = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const y = row + dy;
        const x = column + dx;
        if ((dx || dy) && y >= 0 && y < rows && x >= 0 && x < columns) {
          result.push(cells[indexOf(y, x)]);
        }
      }
    }
    return result;
  };

  function formatTime(value) {
    return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  }

  function updateTimer() {
    timerElement.textContent = formatTime(seconds);
  }

  function experienceRequired() {
    return earlyLevels[player.level - 1]?.experience ?? player.level + 5;
  }

  function maxHealth(level) {
    if (level >= 13) return 13 + Math.floor((level - 13) / 2);
    if (level >= 11) return level;
    return earlyLevels[level - 1]?.maxHp ?? 7 + Math.floor((level - 4) / 2);
  }

  function getBestTime() {
    try {
      const value = localStorage.getItem("dragon-sweeper-best-10x13");
      const saved = Number(value);
      return value !== null && Number.isFinite(saved) && saved >= 0 ? saved : null;
    } catch (error) {
      console.warn("最短記録を読み込めませんでした。", error);
      return null;
    }
  }

  function updateBestTime() {
    const best = getBestTime();
    bestElement.textContent = best === null ? "--:--" : formatTime(best);
  }

  function updatePlayer() {
    const required = experienceRequired();
    heroButton.textContent = `昇級: 佐藤 (${player.level})`;
    heroButton.setAttribute(
      "aria-label",
      `昇級: 佐藤 (${player.level})。必要実績 ${required}`,
    );
    heroButton.disabled = finished || masked || player.experience < required;
    healthElement.textContent = `${player.hp}/${player.maxHp}`;
    experienceElement.textContent = `${player.experience}/${required}`;
  }

  function makeBoard() {
    cells = Array.from({ length: rows * columns }, (_, id) => ({
      id,
      power: 0,
      clue: 0,
      revealed: false,
      flagged: false,
      trap: false,
      trapTriggered: false,
      boss: false,
      bossDefeated: false,
      enemy: null,
      item: null,
      itemCollected: false,
    }));
    player = { level: 1, hp: 5, maxHp: 5, experience: 0 };
    const boss = cells[indexOf(Math.floor(rows / 2), Math.floor(columns / 2))];
    boss.boss = true;
    boss.power = bossLevel;
    const orbCandidates = cells.filter((cell) => {
      const row = Math.floor(cell.id / columns);
      const column = cell.id % columns;
      return !cell.boss && row >= 2 && row < rows - 2 && column >= 2 && column < columns - 2;
    });
    orbCandidates[Math.floor(Math.random() * orbCandidates.length)].item = "orb";
    started = false;
    finished = false;
    flagMode = false;
    flagModeButton.setAttribute("aria-pressed", "false");
    flagModeButton.textContent = "マーク: OFF";
    seconds = 0;
    clearInterval(timerId);
    updateTimer();
    updatePlayer();
    flagsElement.textContent = String(trapCount).padStart(2, "0");
    statusElement.textContent = "中央の黒田 (13) の案件を処理してください。";
    battleLogElement.textContent = "処理記録: 未発生";
    nameBox.textContent = "A1";
    formulaBox.textContent = "セルを選択してください";
    updateBestTime();
    renderBoard();
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function placeContents(firstCell) {
    const firstRow = Math.floor(firstCell.id / columns);
    const firstColumn = firstCell.id % columns;
    const safeStart = new Set([
      firstCell.id,
      ...neighbors(firstRow, firstColumn).map((cell) => cell.id),
    ]);
    const candidates = shuffle(cells.filter(
      (cell) => !cell.boss && cell.item !== "orb" && !safeStart.has(cell.id),
    ));
    let cursor = 0;
    for (let i = 0; i < trapCount; i += 1) {
      const cell = candidates[cursor];
      cell.trap = true;
      cell.power = trapLevel;
      cursor += 1;
    }
    for (const type of enemyTypes) {
      for (let i = 0; i < type.count; i += 1) {
        const cell = candidates[cursor];
        cell.enemy = { name: type.name, level: type.level, defeated: false };
        cell.power = type.level;
        cursor += 1;
      }
    }
    for (let i = 0; i < heartCount; i += 1) {
      candidates[cursor].item = "heart";
      cursor += 1;
    }
    updateClues();
    started = true;
    timerId = setInterval(() => {
      if (!masked && !finished) {
        seconds += 1;
        updateTimer();
      }
    }, 1000);
  }

  function updateClues() {
    for (const cell of cells) {
      const row = Math.floor(cell.id / columns);
      const column = cell.id % columns;
      cell.clue = neighbors(row, column).reduce((sum, neighbor) => sum + neighbor.power, 0);
    }
  }

  function columnName(column) {
    let name = "";
    for (let number = column + 1; number > 0; number = Math.floor((number - 1) / 26)) {
      name = String.fromCharCode(65 + ((number - 1) % 26)) + name;
    }
    return name;
  }

  function renderBoard() {
    const head = document.createElement("thead");
    const headerRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    headerRow.append(corner);
    for (let column = 0; column < columns; column += 1) {
      const th = document.createElement("th");
      th.textContent = columnName(column);
      headerRow.append(th);
    }
    head.append(headerRow);
    const body = document.createElement("tbody");
    for (let row = 0; row < rows; row += 1) {
      const tr = document.createElement("tr");
      const rowHeader = document.createElement("th");
      rowHeader.textContent = String(row + 1);
      tr.append(rowHeader);
      for (let column = 0; column < columns; column += 1) {
        const cell = cells[indexOf(row, column)];
        const td = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.cell = String(cell.id);
        button.setAttribute("aria-label", cellLabel(cell, row, column));
        if (cell.boss) {
          button.classList.add("revealed", "boss");
          button.textContent = cell.bossDefeated ? "完了" : `${bossName}(${bossLevel})`;
        } else if (cell.item === "orb" && !cell.revealed) {
          button.classList.add("revealed", "orb");
          button.textContent = "照会";
        } else if (cell.revealed) {
          button.classList.add("revealed");
          if (cell.trap) {
            button.classList.add("trap");
            button.textContent = `保留(${trapLevel})`;
          } else if (cell.enemy?.defeated && !cell.enemy.experienceClaimed) {
            button.classList.add("item");
            button.textContent = `実績(${cell.enemy.level})`;
          } else if (cell.item === "trap-converter") {
            button.classList.add("item");
            button.textContent = cell.itemCollected ? "使用済" : "田吾作";
          } else if (cell.item === "experience") {
            button.classList.add("item");
            button.textContent = cell.itemCollected ? "計上済" : "実績(3)";
          } else if (cell.enemy) {
            button.classList.add("enemy");
            if (cell.enemy.defeated) button.classList.add("defeated");
            button.textContent = `${cell.enemy.name}(${cell.enemy.level})`;
          } else if (cell.item === "heart") {
            button.classList.add("heart");
            button.textContent = cell.itemCollected ? "補充済" : "補充";
          } else if (cell.item === "orb") {
            button.classList.add("orb");
            button.textContent = cell.itemCollected ? "照会済" : "照会";
          } else if (cell.clue) {
            button.classList.add("number");
            button.textContent = String(cell.clue);
          } else {
            button.classList.add("empty");
          }
        } else if (cell.flagged) {
          button.classList.add("flagged");
          button.textContent = "⚑";
        }
        button.addEventListener("click", (event) => {
          if (event.shiftKey || flagMode) toggleFlag(cell);
          else reveal(cell);
        });
        button.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          toggleFlag(cell);
        });
        td.append(button);
        tr.append(td);
      }
      body.append(tr);
    }
    boardElement.replaceChildren(head, body);
  }

  function cellLabel(cell, row, column) {
    const position = `${columnName(column)}${row + 1}`;
    if (cell.flagged) return `${position}: マーク済み`;
    if (cell.boss) return `${position}: ${bossName} (${bossLevel})`;
    if (cell.item === "orb" && !cell.revealed) return `${position}: 照会`;
    if (!cell.revealed) return `${position}: 未確認`;
    if (cell.trap) return `${position}: 保留 (${trapLevel})`;
    if (cell.item === "trap-converter" && cell.enemy?.experienceClaimed) return `${position}: 田吾作 使用済`;
    if (cell.enemy?.defeated && !cell.enemy.experienceClaimed) return `${position}: ${cell.enemy.name} 実績 ${cell.enemy.level} 未受領`;
    if (cell.item === "trap-converter") return `${position}: 田吾作${cell.itemCollected ? " 使用済" : ""}`;
    if (cell.item === "experience") return `${position}: 実績 3${cell.itemCollected ? " 計上済" : ""}`;
    if (cell.enemy) return `${position}: ${cell.enemy.name} (${cell.enemy.level})`;
    if (cell.item === "heart") return `${position}: 補充${cell.itemCollected ? " 使用済" : ""}`;
    if (cell.item === "orb") return `${position}: 照会${cell.itemCollected ? " 使用済" : ""}`;
    return `${position}: 周囲の数値合計 ${cell.clue}`;
  }

  function setSelectedCell(cell) {
    const row = Math.floor(cell.id / columns);
    const column = cell.id % columns;
    nameBox.textContent = `${columnName(column)}${row + 1}`;
  }

  function gameOver(message) {
    finished = true;
    clearInterval(timerId);
    player.hp = 0;
    updatePlayer();
    statusElement.textContent = message;
    formulaBox.textContent = "処理終了";
    battleLogElement.textContent = "処理記録: 対応終了";
    for (const cell of cells) {
      if (cell.trap || cell.enemy || cell.boss) cell.revealed = true;
    }
  }

  function finishGame() {
    finished = true;
    clearInterval(timerId);
    statusElement.textContent = `${bossName} (${bossLevel}) の案件を処理。作業が完了しました。`;
    formulaBox.textContent = "作業完了";
    const best = getBestTime();
    if (best === null || seconds < best) {
      try {
        localStorage.setItem("dragon-sweeper-best-10x13", String(seconds));
      } catch (error) {
        console.warn("最短記録を保存できませんでした。", error);
      }
      updateBestTime();
    }
    updatePlayer();
  }

  function levelUp() {
    const required = experienceRequired();
    if (finished || masked || player.experience < required) return;
    player.experience -= required;
    player.level += 1;
    player.maxHp = maxHealth(player.level);
    player.hp = player.maxHp;
    statusElement.textContent = `佐藤 (${player.level}) に更新。稼働が全回復しました。`;
    battleLogElement.textContent = `更新。次の必要実績 ${experienceRequired()}。`;
    formulaBox.textContent = `佐藤 (${player.level})。稼働全回復`;
    updatePlayer();
  }

  function defeatEnemy(cell) {
    const { name, level } = cell.enemy;
    if (player.hp < level) {
      gameOver(`${name} (${level}) の処理に必要な稼働が不足しています。`);
      return;
    }
    player.hp -= level;
    cell.enemy.defeated = true;
    cell.enemy.experienceClaimed = false;
    cell.power = 0;
    if (level === 10) cell.item = "trap-converter";
    updateClues();
    updatePlayer();
    statusElement.textContent = `${name} (${level}) の案件を処理。稼働 -${level}。再度選択すると実績を受領します。`;
    battleLogElement.textContent = `${name} (${level})。稼働 -${level}。実績 ${level} は未受領。`;
    if (level === 10) statusElement.textContent += " 田吾作が出現しました。";
    formulaBox.textContent = `案件処理。稼働 -${level}。実績受領待ち`;
    if (player.hp === 0) {
      statusElement.textContent += " 更新または補充が必要です。";
    }
  }

  function revealTrap(cell) {
    cell.trapTriggered = true;
    if (player.hp < trapLevel) {
      gameOver("保留案件の処理に必要な稼働が不足しています。");
      return;
    }
    player.hp -= trapLevel;
    cell.power = 0;
    updateClues();
    updatePlayer();
    statusElement.textContent = `保留案件を処理。稼働が${trapLevel}減少しました。`;
    battleLogElement.textContent = `保留 (${trapLevel})。稼働 -${trapLevel}。`;
    formulaBox.textContent = `保留案件。稼働 -${trapLevel}`;
    if (player.hp === 0) statusElement.textContent += " 更新または補充が必要です。";
    cell.revealed = true;
  }

  function revealBoss(cell) {
    if (player.hp < bossLevel) {
      gameOver(`${bossName} (${bossLevel}) の処理に必要な稼働が不足しています。`);
      return;
    }
    player.hp -= bossLevel;
    cell.bossDefeated = true;
    updatePlayer();
    battleLogElement.textContent = `${bossName} (${bossLevel}) の案件を処理。稼働 -${bossLevel}。`;
    finishGame();
  }

  function revealOrbArea(orbCell) {
    const row = Math.floor(orbCell.id / columns);
    const column = orbCell.id % columns;
    const offsets = [[-2, 0], [2, 0], [0, -2], [0, 2]];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dy || dx) offsets.push([dy, dx]);
      }
    }
    for (const [dy, dx] of offsets) {
      const target = cells[indexOf(row + dy, column + dx)];
      target.flagged = false;
      exposeCell(target, true);
    }
    flagsElement.textContent = String(trapCount - cells.filter((cell) => cell.flagged).length).padStart(2, "0");
    statusElement.textContent = "照会を実施。中心を含む13マスを確認しました。";
    battleLogElement.textContent = "照会。中心を含む13マスを確認。";
  }

  function exposeCell(cell, fromOrb = false) {
    if (cell.revealed || cell.flagged || finished) return;
    cell.revealed = true;
    if (cell.trap) {
      if (!fromOrb) revealTrap(cell);
    } else if (cell.enemy) {
      if (!fromOrb) defeatEnemy(cell);
    } else if (cell.boss) {
      if (!fromOrb) revealBoss(cell);
    } else if (cell.item === "heart") {
      statusElement.textContent = "補充を確認。再度選択すると稼働を全回復します。";
    } else if (cell.item === "orb") {
      cell.itemCollected = true;
      statusElement.textContent = "照会を実施。周囲のマスを確認します。";
      formulaBox.textContent = "照会を実施";
      revealOrbArea(cell);
    } else if (!fromOrb && cell.clue === 0) {
      floodReveal(cell);
    }
  }

  function floodReveal(origin) {
    const queue = [origin];
    while (queue.length && !finished) {
      const current = queue.pop();
      const row = Math.floor(current.id / columns);
      const column = current.id % columns;
      for (const cell of neighbors(row, column)) {
        if (
          cell.revealed || cell.flagged || cell.trap || cell.enemy
          || cell.boss || cell.item
        ) continue;
        cell.revealed = true;
        if (cell.clue === 0) queue.push(cell);
      }
    }
  }

  function reveal(cell) {
    if (finished || masked) return;
    if (cell.flagged && !cell.boss) return;
    if (!started) placeContents(cell);
    setSelectedCell(cell);
    if (cell.boss) revealBoss(cell);
    else if (!cell.revealed) exposeCell(cell);
    else if (cell.trap && !cell.trapTriggered) revealTrap(cell);
    else if (cell.enemy && !cell.enemy.defeated) defeatEnemy(cell);
    else if (cell.item === "heart" && !cell.itemCollected) {
      player.hp = player.maxHp;
      cell.itemCollected = true;
      updatePlayer();
      statusElement.textContent = "補充を使用。稼働が全回復しました。";
      battleLogElement.textContent = "補充。稼働全回復。";
    } else if (cell.enemy?.defeated && !cell.enemy.experienceClaimed) {
      cell.enemy.experienceClaimed = true;
      player.experience += cell.enemy.level;
      updatePlayer();
      statusElement.textContent = `${cell.enemy.name} (${cell.enemy.level}) の実績を受領。実績 +${cell.enemy.level}。`;
      battleLogElement.textContent = `実績受領。実績 +${cell.enemy.level}。`;
    } else if (cell.item === "trap-converter" && !cell.itemCollected) {
      cell.itemCollected = true;
      for (const target of cells) {
        if (!target.trap) continue;
        target.trap = false;
        target.power = 0;
        target.item = "experience";
        target.revealed = true;
        target.flagged = false;
      }
      updateClues();
      flagsElement.textContent = String(trapCount - cells.filter((item) => item.flagged).length).padStart(2, "0");
      statusElement.textContent = "保留案件を確認し、実績に変換しました。";
      battleLogElement.textContent = "田吾作。各マスの実績 +3。";
    } else if (cell.item === "experience" && !cell.itemCollected) {
      cell.itemCollected = true;
      player.experience += 3;
      updatePlayer();
      statusElement.textContent = "実績を計上。実績 +3。";
      battleLogElement.textContent = "実績計上。実績 +3。";
    }
    if (!finished) {
      if (cell.boss) formulaBox.textContent = `${bossName} (${bossLevel})`;
      else if (cell.trap) formulaBox.textContent = `保留 (${trapLevel})`;
      else if (cell.enemy?.defeated && !cell.enemy.experienceClaimed) formulaBox.textContent = `実績受領待ち (+${cell.enemy.level})`;
      else if (cell.item === "trap-converter") formulaBox.textContent = cell.itemCollected ? "田吾作 使用済" : "田吾作";
      else if (cell.item === "experience") formulaBox.textContent = cell.itemCollected ? "実績 計上済" : "実績 (+3)";
      else if (cell.enemy) formulaBox.textContent = `${cell.enemy.name} (${cell.enemy.level})`;
      else if (cell.item === "heart") formulaBox.textContent = cell.itemCollected ? "補充 使用済" : "補充";
      else if (cell.item === "orb") formulaBox.textContent = cell.itemCollected ? "照会 使用済" : "照会";
      else formulaBox.textContent = `周囲の数値合計: ${cell.clue}`;
    }
    renderBoard();
  }

  function toggleFlag(cell) {
    if (finished || masked || cell.revealed || cell.boss || cell.item === "orb") return;
    if (!cell.flagged && cells.filter((item) => item.flagged).length >= trapCount) return;
    cell.flagged = !cell.flagged;
    const remaining = trapCount - cells.filter((item) => item.flagged).length;
    flagsElement.textContent = String(remaining).padStart(2, "0");
    setSelectedCell(cell);
    formulaBox.textContent = cell.flagged ? "マークを配置" : "マークを解除";
    renderBoard();
  }

  function toggleFlagMode() {
    if (finished || masked) return;
    flagMode = !flagMode;
    flagModeButton.setAttribute("aria-pressed", String(flagMode));
    flagModeButton.textContent = `マーク: ${flagMode ? "ON" : "OFF"}`;
  }

  function showView(view) {
    masked = view === "work";
    gameView.hidden = view !== "game";
    guideView.hidden = view !== "guide";
    workView.hidden = view !== "work";
    gameSheetButton.classList.toggle("active", view === "game");
    guideSheetButton.classList.toggle("active", view === "guide");
    disguiseButton.textContent = masked ? "管理表に戻る" : "業務画面";
    updatePlayer();
  }

  document.querySelector("#new-game").addEventListener("click", makeBoard);
  heroButton.addEventListener("click", levelUp);
  flagModeButton.addEventListener("click", toggleFlagMode);
  gameSheetButton.addEventListener("click", () => showView("game"));
  guideSheetButton.addEventListener("click", () => showView("guide"));
  disguiseButton.addEventListener("click", () => showView(masked ? "game" : "work"));
  makeBoard();
})();
