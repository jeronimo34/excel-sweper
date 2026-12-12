(() => {
  const columns = 10;
  const rows = 13;
  const trapCount = 10;
  const heartCount = 6;
  const enemyTypes = [
    { name: "田中", level: 1, count: 10 },
    { name: "鈴木", level: 2, count: 5 },
    { name: "高橋", level: 3, count: 5 },
    { name: "山本", level: 4, count: 4 },
    { name: "渡辺", level: 5, count: 7 },
    { name: "藤田", level: 5, count: 1 },
    { name: "中村", level: 6, count: 2 },
    { name: "小林", level: 7, count: 1 },
    { name: "加藤", level: 8, count: 5 },
    { name: "吉田", level: 9, count: 2 },
    { name: "山田", level: 10, count: 1 },
    { name: "木村", level: 1, count: 1 },
    { name: "清水", level: 11, count: 1 },
  ];
  const bossName = "龍崎";
  const bossLevel = 13;
  const trapLevel = 100;
  const earlyLevels = [
    { maxHp: 5, experience: 4 },
    { maxHp: 6, experience: 7 },
    { maxHp: 6, experience: 9 },
    { maxHp: 7, experience: 9 },
    { maxHp: 7, experience: 10 },
  ];
  const level15ExperienceRequired = 34;
  const boardElement = document.querySelector("#board");
  const statusElement = document.querySelector("#status");
  const gameView = document.querySelector("#game-view");
  const guideView = document.querySelector("#guide-view");
  const gameSheetButton = document.querySelector("#game-sheet");
  const guideSheetButton = document.querySelector("#guide-sheet");
  const nameBox = document.querySelector("#name-box");
  const formulaBox = document.querySelector("#formula-box");
  const heroButton = document.querySelector("#hero-levelup");
  const healthElement = document.querySelector("#health");
  const experienceElement = document.querySelector("#experience");
  const markMenuElement = document.querySelector("#mark-menu");
  const markMenuTitleElement = document.querySelector("#mark-menu-title");
  const markMenuOptionsElement = document.querySelector("#mark-menu-options");

  let cells;
  let player;
  let started;
  let finished;
  let selectedMark = "tagosaku";
  let markMenuCell = null;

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

  function markerText(mark) {
    if (mark === "tagosaku") return "田吾作";
    if (mark === "safe") return "確認済";
    return `敵(${Number(mark.slice("enemy-".length))})`;
  }

  function markerLabel(mark) {
    if (mark === "tagosaku") return `田吾作 (${trapLevel})`;
    if (mark === "safe") return "確認済（安全）";
    return `敵レベル (${Number(mark.slice("enemy-".length))})`;
  }

  function createMarkMenu() {
    const options = [
      ["tagosaku", "田吾作"],
      ...Array.from({ length: 11 }, (_, index) => {
        const level = index + 1;
        return [`enemy-${level}`, `敵(${level})`];
      }),
      ["safe", "確認済"],
      ["clear", "解除"],
    ];
    for (const [mark, label] of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.mark = mark;
      button.textContent = label;
      button.setAttribute("aria-label", mark === "clear" ? "マーク解除" : markerLabel(mark));
      button.addEventListener("click", () => {
        if (!markMenuCell) return;
        toggleFlag(markMenuCell, mark);
        closeMarkMenu(true);
      });
      markMenuOptionsElement.append(button);
    }
  }

  function openMarkMenu(cell, button) {
    if (finished || cell.revealed || cell.boss || cell.item === "orb") {
      closeMarkMenu();
      return;
    }
    markMenuCell = cell;
    const row = Math.floor(cell.id / columns);
    const column = cell.id % columns;
    markMenuTitleElement.textContent = `${columnName(column)}${row + 1} の分類`;
    markMenuElement.style.left = "8px";
    markMenuElement.style.top = "8px";
    markMenuElement.hidden = false;
    const menuRect = markMenuElement.getBoundingClientRect();
    const cellRect = button.getBoundingClientRect();
    const left = Math.min(Math.max(8, cellRect.left), innerWidth - menuRect.width - 8);
    const below = cellRect.bottom + 4;
    const top = below + menuRect.height <= innerHeight - 8
      ? below
      : Math.max(8, cellRect.top - menuRect.height - 4);
    markMenuElement.style.left = `${left}px`;
    markMenuElement.style.top = `${top}px`;
    markMenuOptionsElement.querySelector("button")?.focus();
  }

  function closeMarkMenu(restoreFocus = false) {
    const cellId = markMenuCell?.id;
    markMenuElement.hidden = true;
    markMenuCell = null;
    if (restoreFocus && cellId !== undefined) {
      boardElement.querySelector(`button[data-cell="${cellId}"]`)?.focus();
    }
  }

  function experienceRequired() {
    if (player.level === 15) return level15ExperienceRequired;
    return earlyLevels[player.level - 1]?.experience ?? player.level + 5;
  }

  function maxHealth(level) {
    if (level >= 14) return 13 + Math.floor((level - 14) / 2);
    if (level === 13) return 12;
    if (level >= 11) return level;
    return earlyLevels[level - 1]?.maxHp ?? 7 + Math.floor((level - 4) / 2);
  }

  function updatePlayer() {
    const required = experienceRequired();
    heroButton.textContent = `昇級: 佐藤 (${player.level})`;
    heroButton.setAttribute(
      "aria-label",
      `昇級: 佐藤 (${player.level})。必要実績 ${required}`,
    );
    heroButton.hidden = finished || player.experience < required;
    heroButton.disabled = finished || player.experience < required;
    healthElement.textContent = `${player.hp}/${player.maxHp}`;
    experienceElement.textContent = `${player.experience}/${required}`;
  }

  function makeBoard() {
    cells = Array.from({ length: rows * columns }, (_, id) => ({
      id,
      power: 0,
      clue: 0,
      revealed: false,
      mark: null,
      trap: false,
      trapTriggered: false,
      boss: false,
      bossDefeated: false,
      enemy: null,
      enemyReward: null,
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
    selectedMark = "tagosaku";
    closeMarkMenu();
    updatePlayer();
    statusElement.textContent = "中央の龍崎 (13) の案件を処理してください。";
    nameBox.textContent = "A1";
    formulaBox.textContent = "セルを選択してください";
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
    const kimuraType = enemyTypes.find((type) => type.name === "木村");
    const katoType = enemyTypes.find((type) => type.name === "加藤");
    if (!kimuraType || !katoType) throw new Error("木村または加藤の設定がありません。");

    const kimuraCell = shuffle(cells.filter((cell) => {
      const row = Math.floor(cell.id / columns);
      const column = cell.id % columns;
      const onOuterEdge = row === 0 || row === rows - 1 || column === 0 || column === columns - 1;
      if (!onOuterEdge || cell.boss || cell.item === "orb" || safeStart.has(cell.id)) return false;
      const surrounding = neighbors(row, column);
      return surrounding.length === 5 && surrounding.every(
        (neighbor) => !neighbor.boss && neighbor.item !== "orb" && !safeStart.has(neighbor.id),
      );
    }))[0];
    if (!kimuraCell) throw new Error("木村の配置場所を確保できません。");

    const kimuraRow = Math.floor(kimuraCell.id / columns);
    const kimuraColumn = kimuraCell.id % columns;
    const katoCells = neighbors(kimuraRow, kimuraColumn);
    kimuraCell.enemy = { name: kimuraType.name, level: kimuraType.level, defeated: false };
    kimuraCell.power = kimuraType.level;
    for (const cell of katoCells) {
      cell.enemy = { name: katoType.name, level: katoType.level, defeated: false };
      cell.power = katoType.level;
    }

    const reserved = new Set([kimuraCell.id, ...katoCells.map((cell) => cell.id)]);
    const candidates = shuffle(cells.filter(
      (cell) => !cell.boss && cell.item !== "orb" && !safeStart.has(cell.id)
        && !reserved.has(cell.id),
    ));
    let cursor = 0;
    for (let i = 0; i < trapCount; i += 1) {
      const cell = candidates[cursor];
      cell.trap = true;
      cell.power = trapLevel;
      cursor += 1;
    }
    for (const type of enemyTypes) {
      if (type.name === kimuraType.name || type.name === katoType.name) continue;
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
        let longPressTimer;
        let longPressTriggered = false;
        let pointerStart;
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
            button.textContent = `田吾作(${trapLevel})`;
          } else if (finished && cell.item === "heart") {
            button.classList.add("heart");
            button.textContent = "補充";
          } else if (cell.enemyReward && !cell.enemyReward.claimed) {
            button.classList.add("item", "pending-experience");
            button.textContent = `実績（${cell.enemyReward.level}）`;
          } else if (cell.item === "trap-converter" && !cell.itemCollected) {
            button.classList.add("item");
            button.textContent = "一括処理";
          } else if (cell.item === "watanabe-reveal" && !cell.itemCollected) {
            button.classList.add("item");
            button.textContent = "渡辺照会";
          } else if (cell.item === "experience") {
            button.classList.add("item");
            button.textContent = cell.itemCollected ? "賞与済" : "賞与(3)";
          } else if (cell.enemy) {
            button.classList.add("enemy");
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
        } else if (cell.mark) {
          button.classList.add("flagged");
          button.classList.add(`mark-${cell.mark}`);
          button.textContent = markerText(cell.mark);
          button.title = `${markerLabel(cell.mark)} マーク`;
        }
        button.addEventListener("click", (event) => {
          if (longPressTriggered) {
            longPressTriggered = false;
            event.preventDefault();
            return;
          }
          if (event.shiftKey) {
            closeMarkMenu();
            toggleFlag(cell, selectedMark);
          } else if (cell.mark && !cell.boss) {
            closeMarkMenu();
            toggleFlag(cell, "clear");
          } else reveal(cell);
        });
        button.addEventListener("pointerdown", (event) => {
          if (event.pointerType !== "touch" || event.button !== 0) return;
          longPressTriggered = false;
          pointerStart = { x: event.clientX, y: event.clientY };
          longPressTimer = window.setTimeout(() => {
            longPressTriggered = true;
            openMarkMenu(cell, button);
          }, 500);
        });
        button.addEventListener("pointermove", (event) => {
          if (!pointerStart || event.pointerType !== "touch") return;
          if (Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 10) {
            window.clearTimeout(longPressTimer);
            pointerStart = null;
          }
        });
        const cancelLongPress = () => {
          window.clearTimeout(longPressTimer);
          pointerStart = null;
        };
        button.addEventListener("pointerup", cancelLongPress);
        button.addEventListener("pointercancel", cancelLongPress);
        button.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          openMarkMenu(cell, button);
        });
        td.append(button);
        tr.append(td);
      }
      body.append(tr);
    }
    boardElement.replaceChildren(head, body);
    updateEnemyCounts();
  }

  function updateEnemyCounts() {
    const remaining = new Map();
    if (started) {
      for (const cell of cells) {
        if (!cell.enemy) continue;
        const level = cell.enemy.level;
        remaining.set(level, (remaining.get(level) ?? 0) + 1);
      }
    } else {
      for (const enemy of enemyTypes) {
        remaining.set(enemy.level, (remaining.get(enemy.level) ?? 0) + enemy.count);
      }
    }

    let total = 0;
    for (const element of document.querySelectorAll("[data-enemy-level]")) {
      const count = remaining.get(Number(element.dataset.enemyLevel)) ?? 0;
      element.textContent = String(count);
      total += count;
    }
    document.querySelector("#enemy-total").textContent = String(total);
  }

  function cellLabel(cell, row, column) {
    const position = `${columnName(column)}${row + 1}`;
    if (cell.mark) return `${position}: ${markerLabel(cell.mark)} マーク`;
    if (cell.boss) return `${position}: ${bossName} (${bossLevel})`;
    if (cell.item === "orb" && !cell.revealed) return `${position}: 照会`;
    if (!cell.revealed) return `${position}: 未確認`;
    if (cell.trap) return `${position}: 田吾作 (${trapLevel})`;
    if (finished && cell.item === "heart") return `${position}: 補充`;
    if (cell.enemyReward && !cell.enemyReward.claimed) {
      return `${position}: 周囲の数値合計 ${cell.clue}。実績 ${cell.enemyReward.level} 未受領`;
    }
    if (cell.item === "trap-converter" && !cell.itemCollected) return `${position}: 一括処理`;
    if (cell.item === "watanabe-reveal" && !cell.itemCollected) return `${position}: 渡辺照会`;
    if (cell.item === "experience") return `${position}: 賞与 3${cell.itemCollected ? " 受領済" : ""}`;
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
    player.hp = 0;
    updatePlayer();
    statusElement.textContent = message;
    formulaBox.textContent = "処理終了";
    for (const cell of cells) {
      if (cell.trap || cell.enemy || cell.boss || cell.item === "heart") {
        cell.revealed = true;
      }
      if (cell.item === "heart") cell.mark = null;
    }
  }

  function finishGame() {
    finished = true;
    for (const cell of cells) {
      cell.revealed = true;
      cell.mark = null;
    }
    statusElement.textContent = `${bossName} (${bossLevel}) の案件を処理。稼働 -${bossLevel}。作業が完了しました。`;
    formulaBox.textContent = "作業完了";
    updatePlayer();
  }

  function levelUp() {
    const required = experienceRequired();
    if (finished || player.experience < required) return;
    player.experience -= required;
    player.level += 1;
    player.maxHp = maxHealth(player.level);
    player.hp = player.maxHp;
    statusElement.textContent = `佐藤 (${player.level}) に更新。稼働が全回復しました。`;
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
    cell.enemy = null;
    cell.enemyReward = { name, level, claimed: false };
    if (name === "吉田") cell.item = "heart";
    cell.power = 0;
    cell.revealed = true;
    updateClues();
    updatePlayer();
    statusElement.textContent = `${name} (${level}) の案件を処理。稼働 -${level}。再度選択すると実績を受領します。`;
    if (name === "藤田") {
      revealEnemiesByName("田中");
      statusElement.textContent += " 田中 (1) の位置を全て確認しました。";
    }
    if (name === "吉田") statusElement.textContent += " 補充が出現しました。";
    formulaBox.textContent = `案件処理。稼働 -${level}。実績受領待ち`;
    if (player.hp === 0) {
      statusElement.textContent += " 更新または補充が必要です。";
    }
  }

  function revealEnemiesByName(name) {
    for (const cell of cells) {
      if (cell.enemy?.name !== name) continue;
      cell.mark = null;
      cell.revealed = true;
    }
  }

  function revealTrap(cell) {
    cell.trapTriggered = true;
    if (player.hp < trapLevel) {
      gameOver("田吾作 (100) の処理に必要な稼働が不足しています。");
      return;
    }
    player.hp -= trapLevel;
    cell.power = 0;
    updateClues();
    updatePlayer();
    statusElement.textContent = `田吾作を処理。稼働が${trapLevel}減少しました。`;
    formulaBox.textContent = `田吾作。稼働 -${trapLevel}`;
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
      target.mark = null;
      exposeCell(target, true);
    }
    statusElement.textContent = "照会を実施。中心を含む13マスを確認しました。";
  }

  function exposeCell(cell, fromOrb = false) {
    if (cell.revealed || cell.mark || finished) return;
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
      cell.item = null;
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
          cell.revealed || cell.mark || cell.trap || cell.enemy
          || cell.boss || cell.item
        ) continue;
        cell.revealed = true;
        if (cell.clue === 0) queue.push(cell);
      }
    }
  }

  function reveal(cell) {
    if (finished) return;
    if (cell.mark && !cell.boss) return;
    if (!started) placeContents(cell);
    setSelectedCell(cell);
    if (cell.boss) revealBoss(cell);
    else if (!cell.revealed) exposeCell(cell);
    else if (cell.trap && !cell.trapTriggered) revealTrap(cell);
    else if (cell.enemy) defeatEnemy(cell);
    else if (cell.enemyReward && !cell.enemyReward.claimed) {
      cell.enemyReward.claimed = true;
      player.experience += cell.enemyReward.level;
      if (cell.enemyReward.level === 10) cell.item = "trap-converter";
      if (cell.enemyReward.name === "木村") cell.item = "watanabe-reveal";
      updatePlayer();
      statusElement.textContent = `${cell.enemyReward.name} (${cell.enemyReward.level}) の実績を受領。実績 +${cell.enemyReward.level}。`;
      if (cell.enemyReward.level === 10) statusElement.textContent += " 同じマスに一括処理が出現しました。";
      if (cell.enemyReward.name === "木村") statusElement.textContent += " 同じマスに渡辺照会が出現しました。";
      if (cell.enemyReward.name === "吉田") statusElement.textContent += " 同じマスに補充が出現しています。";
    } else if (cell.item === "heart" && !cell.itemCollected) {
      player.hp = player.maxHp;
      cell.itemCollected = true;
      cell.item = null;
      updatePlayer();
      statusElement.textContent = "補充を使用。稼働が全回復しました。";
    } else if (cell.item === "trap-converter" && !cell.itemCollected) {
      cell.itemCollected = true;
      for (const target of cells) {
        if (!target.trap) continue;
        target.trap = false;
        target.power = 0;
        target.item = "experience";
        target.revealed = true;
        target.mark = null;
      }
      updateClues();
      cell.item = null;
      statusElement.textContent = "一括処理を実施。田吾作を全て実績3の賞与に変換しました。";
    } else if (cell.item === "watanabe-reveal" && !cell.itemCollected) {
      cell.itemCollected = true;
      revealEnemiesByName("渡辺");
      cell.item = null;
      statusElement.textContent = "渡辺照会を実施。渡辺 (5) の位置を全て確認しました。";
    } else if (cell.item === "experience" && !cell.itemCollected) {
      cell.itemCollected = true;
      player.experience += 3;
      cell.item = null;
      updatePlayer();
      statusElement.textContent = "賞与を受領。実績 +3。";
    }
    if (!finished) {
      if (cell.boss) formulaBox.textContent = `${bossName} (${bossLevel})`;
      else if (cell.trap) formulaBox.textContent = `田吾作 (${trapLevel})`;
      else if (cell.enemyReward && !cell.enemyReward.claimed) formulaBox.textContent = `実績受領待ち (+${cell.enemyReward.level})`;
      else if (cell.item === "trap-converter" && !cell.itemCollected) formulaBox.textContent = "一括処理";
      else if (cell.item === "watanabe-reveal" && !cell.itemCollected) formulaBox.textContent = "渡辺照会";
      else if (cell.item === "experience") formulaBox.textContent = cell.itemCollected ? "賞与 受領済" : "賞与 (+3)";
      else if (cell.enemy) formulaBox.textContent = `${cell.enemy.name} (${cell.enemy.level})`;
      else if (cell.item === "heart") formulaBox.textContent = cell.itemCollected ? "補充 使用済" : "補充";
      else if (cell.item === "orb") formulaBox.textContent = cell.itemCollected ? "照会 使用済" : "照会";
      else formulaBox.textContent = `周囲の数値合計: ${cell.clue}`;
    }
    renderBoard();
  }

  function toggleFlag(cell, mark) {
    if (finished || cell.revealed || cell.boss || cell.item === "orb") return;
    if (mark === "clear") cell.mark = null;
    else {
      selectedMark = mark;
      cell.mark = cell.mark === mark ? null : mark;
    }
    setSelectedCell(cell);
    formulaBox.textContent = cell.mark ? `${markerLabel(cell.mark)}をマーク` : "マークを解除";
    renderBoard();
  }

  function showView(view) {
    const showGame = view === "game";
    gameView.hidden = !showGame;
    guideView.hidden = showGame;
    gameSheetButton.classList.toggle("active", showGame);
    gameSheetButton.setAttribute("aria-selected", String(showGame));
    guideSheetButton.classList.toggle("active", !showGame);
    guideSheetButton.setAttribute("aria-selected", String(!showGame));
    closeMarkMenu();
  }

  markMenuElement.addEventListener("click", (event) => {
    event.stopPropagation();
  });
  document.addEventListener("click", (event) => {
    const target = event.target;
    if (
      !markMenuElement.hidden
      && !markMenuElement.contains(target)
      && !(target instanceof Element && target.closest("#board button[data-cell]"))
    ) closeMarkMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMarkMenu(true);
  });

  document.querySelector("#new-game").addEventListener("click", makeBoard);
  heroButton.addEventListener("click", levelUp);
  gameSheetButton.addEventListener("click", () => showView("game"));
  guideSheetButton.addEventListener("click", () => showView("guide"));
  createMarkMenu();
  makeBoard();
})();
