(() => {
  const columns = 13;
  const rows = 10;
  const trapCount = 9;
  const heartCount = 9;
  const enemyTypes = [
    { name: "スケルトン", symbol: "骨", level: 1, count: 7 },
    { name: "コウモリ", symbol: "蝙", level: 2, count: 5 },
    { name: "剣士", symbol: "剣", level: 3, count: 6 },
    { name: "リザード", symbol: "蜥", level: 4, count: 4 },
    { name: "スライム", symbol: "粘", level: 5, count: 5 },
    { name: "大蛇", symbol: "蛇", level: 6, count: 2 },
    { name: "サラマンダー", symbol: "火", level: 7, count: 2 },
    { name: "紫魔物", symbol: "紫", level: 8, count: 4 },
    { name: "騎士", symbol: "騎", level: 9, count: 1 },
    { name: "大剣士", symbol: "剣", level: 10, count: 1 },
    { name: "魔眼", symbol: "眼", level: 5, count: 3 },
    { name: "魔術師", symbol: "術", level: 1, count: 1 },
    { name: "ミミック", symbol: "宝", level: 11, count: 1 },
  ];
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
      const value = localStorage.getItem("dragon-sweeper-best-13x10");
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
    heroButton.textContent = `ジョージ (${player.level})`;
    heroButton.setAttribute(
      "aria-label",
      `ジョージ (${player.level})。レベルアップに必要な経験値 ${required}`,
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
    const orbCandidates = cells.filter((cell) => !cell.boss);
    orbCandidates[Math.floor(Math.random() * orbCandidates.length)].item = "orb";
    started = false;
    finished = false;
    flagMode = false;
    flagModeButton.setAttribute("aria-pressed", "false");
    flagModeButton.textContent = "旗モード: OFF";
    seconds = 0;
    clearInterval(timerId);
    updateTimer();
    updatePlayer();
    flagsElement.textContent = String(trapCount).padStart(2, "0");
    statusElement.textContent = "中央のドラゴンを討伐してください。数値は周囲の攻撃力合計です。";
    battleLogElement.textContent = "戦闘記録: 未発生";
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
        cell.enemy = { name: type.name, symbol: type.symbol, level: type.level, defeated: false };
        cell.power = type.level;
        cursor += 1;
      }
    }
    for (let i = 0; i < heartCount; i += 1) {
      candidates[cursor].item = "heart";
      cursor += 1;
    }
    for (const cell of cells) {
      const row = Math.floor(cell.id / columns);
      const column = cell.id % columns;
      cell.clue = neighbors(row, column).reduce((sum, neighbor) => sum + neighbor.power, 0);
    }
    started = true;
    timerId = setInterval(() => {
      if (!masked && !finished) {
        seconds += 1;
        updateTimer();
      }
    }, 1000);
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
          button.textContent = cell.bossDefeated ? "討伐" : `龍(${bossLevel})`;
        } else if (cell.item === "orb" && !cell.revealed) {
          button.classList.add("revealed", "orb");
          button.textContent = "青オーブ";
        } else if (cell.revealed) {
          button.classList.add("revealed");
          if (cell.trap) {
            button.classList.add("trap");
            button.textContent = `罠(${trapLevel})`;
          } else if (cell.item === "trap-converter") {
            button.classList.add("item");
            button.textContent = cell.itemCollected ? "変換済" : "罠変換";
          } else if (cell.item === "experience") {
            button.classList.add("item");
            button.textContent = cell.itemCollected ? "取得済" : "経(3)";
          } else if (cell.enemy) {
            button.classList.add("enemy");
            if (cell.enemy.defeated) button.classList.add("defeated");
            button.textContent = `${cell.enemy.symbol}(${cell.enemy.level})`;
          } else if (cell.item === "heart") {
            button.classList.add("heart");
            button.textContent = cell.itemCollected ? "ハート\n使用済" : "ハート";
          } else if (cell.item === "orb") {
            button.classList.add("orb");
            button.textContent = "青オーブ";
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
    if (cell.boss) return `${position}: ドラゴン (${bossLevel})`;
    if (cell.item === "orb" && !cell.revealed) return `${position}: 青オーブ`;
    if (!cell.revealed) return `${position}: 未探索`;
    if (cell.trap) return `${position}: 罠 (${trapLevel})`;
    if (cell.item === "trap-converter") return `${position}: 罠変換${cell.itemCollected ? " 使用済" : ""}`;
    if (cell.item === "experience") return `${position}: 経験値 3${cell.itemCollected ? " 取得済" : ""}`;
    if (cell.enemy) return `${position}: ${cell.enemy.name} (${cell.enemy.level})`;
    if (cell.item === "heart") return `${position}: ハート${cell.itemCollected ? " 使用済" : ""}`;
    if (cell.item === "orb") return `${position}: 青オーブ`;
    return `${position}: 周囲の攻撃力合計 ${cell.clue}`;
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
    formulaBox.textContent = "探索終了";
    battleLogElement.textContent = "戦闘記録: 探索失敗";
    for (const cell of cells) {
      if (cell.trap || cell.enemy || cell.boss) cell.revealed = true;
    }
  }

  function finishGame() {
    finished = true;
    clearInterval(timerId);
    statusElement.textContent = "ドラゴンを討伐。探索を完了しました。";
    formulaBox.textContent = "探索完了";
    const best = getBestTime();
    if (best === null || seconds < best) {
      try {
        localStorage.setItem("dragon-sweeper-best-13x10", String(seconds));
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
    statusElement.textContent = `ジョージ (${player.level}) にレベルアップ。HPが全回復しました。`;
    battleLogElement.textContent = `レベルアップ。次の必要経験値 ${experienceRequired()}。`;
    formulaBox.textContent = `ジョージ (${player.level})。HP全回復`;
    updatePlayer();
  }

  function defeatEnemy(cell) {
    const { name, level } = cell.enemy;
    if (player.hp < level) {
      gameOver(`ジョージは${name} (${level}) に倒されました。`);
      return;
    }
    player.hp -= level;
    player.experience += level;
    cell.enemy.defeated = true;
    if (level === 10) cell.item = "trap-converter";
    updatePlayer();
    statusElement.textContent = `${name} (${level}) を討伐。HPと経験値が更新されました。`;
    battleLogElement.textContent = `${name} (${level})。HP -${level}、経験値 +${level}。`;
    if (level === 10) statusElement.textContent += " 罠変換を発見。再度選択すると使用します。";
    formulaBox.textContent = `敵を討伐。HP -${level}、経験値 +${level}`;
    if (player.hp === 0) {
      statusElement.textContent += " レベルアップまたはハートの取得が必要です。";
    }
  }

  function revealTrap(cell) {
    if (player.hp < trapLevel) {
      gameOver("ジョージは罠に倒されました。");
      return;
    }
    player.hp -= trapLevel;
    updatePlayer();
    statusElement.textContent = `罠を発見。HPが${trapLevel}減少しました。`;
    battleLogElement.textContent = `罠 (${trapLevel})。HP -${trapLevel}。`;
    formulaBox.textContent = `罠に接触。HP -${trapLevel}`;
    if (player.hp === 0) statusElement.textContent += " レベルアップまたはハートの取得が必要です。";
    cell.revealed = true;
  }

  function revealBoss(cell) {
    if (player.hp < bossLevel) {
      gameOver(`ジョージはドラゴン (${bossLevel}) に倒されました。`);
      return;
    }
    player.hp -= bossLevel;
    cell.bossDefeated = true;
    updatePlayer();
    battleLogElement.textContent = `ドラゴン (${bossLevel}) を討伐。HP -${bossLevel}。`;
    finishGame();
  }

  function revealCross(orbCell) {
    const row = Math.floor(orbCell.id / columns);
    const column = orbCell.id % columns;
    const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dy, dx] of directions) {
      for (let distance = 1; distance <= 3; distance += 1) {
        const y = row + dy * distance;
        const x = column + dx * distance;
        if (y < 0 || y >= rows || x < 0 || x >= columns || finished) continue;
        exposeCell(cells[indexOf(y, x)], true);
      }
    }
    if (!finished) {
      statusElement.textContent = "青オーブを取得。十字方向の最大12マスを探索しました。";
      battleLogElement.textContent = "青オーブ。十字方向の最大12マスを開示。";
    }
  }

  function exposeCell(cell, fromOrb = false) {
    if (cell.revealed || cell.flagged || finished) return;
    cell.revealed = true;
    if (cell.trap) {
      revealTrap(cell);
    } else if (cell.enemy) {
      defeatEnemy(cell);
    } else if (cell.boss) {
      revealBoss(cell);
    } else if (cell.item === "heart") {
      statusElement.textContent = "ハートを発見。再度選択するとHPを全回復します。";
    } else if (cell.item === "orb") {
      cell.itemCollected = true;
      statusElement.textContent = "青オーブを取得。十字方向の12マスを探索します。";
      formulaBox.textContent = "青オーブを取得。12マスを開示";
      revealCross(cell);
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
    else if (cell.item === "heart" && !cell.itemCollected) {
      player.hp = player.maxHp;
      cell.itemCollected = true;
      updatePlayer();
      statusElement.textContent = "ハートを使用。HPが全回復しました。";
      battleLogElement.textContent = "ハート。HP全回復。";
    } else if (cell.item === "trap-converter" && !cell.itemCollected) {
      cell.itemCollected = true;
      for (const target of cells) {
        if (!target.trap) continue;
        target.trap = false;
        target.item = "experience";
        target.revealed = true;
        target.flagged = false;
      }
      flagsElement.textContent = String(trapCount - cells.filter((item) => item.flagged).length).padStart(2, "0");
      statusElement.textContent = "罠を明らかにし、経験値アイテムに変換しました。";
      battleLogElement.textContent = "罠変換。各アイテムの経験値 +3。";
    } else if (cell.item === "experience" && !cell.itemCollected) {
      cell.itemCollected = true;
      player.experience += 3;
      updatePlayer();
      statusElement.textContent = "経験値アイテムを取得。経験値 +3。";
      battleLogElement.textContent = "経験値アイテム。経験値 +3。";
    }
    if (!finished) {
      if (cell.boss) formulaBox.textContent = `ドラゴン (${bossLevel})`;
      else if (cell.trap) formulaBox.textContent = `罠 (${trapLevel})`;
      else if (cell.item === "trap-converter") formulaBox.textContent = cell.itemCollected ? "罠変換 使用済" : "罠変換";
      else if (cell.item === "experience") formulaBox.textContent = cell.itemCollected ? "経験値アイテム 取得済" : "経験値アイテム (+3)";
      else if (cell.enemy) formulaBox.textContent = `${cell.enemy.name} (${cell.enemy.level})`;
      else if (cell.item === "heart") formulaBox.textContent = cell.itemCollected ? "ハート 使用済" : "ハート";
      else if (cell.item === "orb") formulaBox.textContent = "青オーブ";
      else formulaBox.textContent = `周囲の攻撃力合計: ${cell.clue}`;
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
    flagModeButton.textContent = `旗モード: ${flagMode ? "ON" : "OFF"}`;
  }

  function showView(view) {
    masked = view === "work";
    gameView.hidden = view !== "game";
    guideView.hidden = view !== "guide";
    workView.hidden = view !== "work";
    gameSheetButton.classList.toggle("active", view === "game");
    guideSheetButton.classList.toggle("active", view === "guide");
    disguiseButton.textContent = masked ? "探索に戻る" : "業務画面";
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
