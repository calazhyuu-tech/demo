(function () {
  var SEARCH_DURATION_MS = 9 * 60 * 60 * 1000;
  var SPEED_UP_STEP_MS = 30 * 60 * 1000;
  var CLAIM_LIMIT = 5;
  var GIFT_LIMIT = 8;
  var PURCHASE_BUNDLE = {
    price: 3.99,
    keys: 20,
    bottles: 2
  };
  var ITEM_DEFS = {
    crate: { label: "木箱", icon: "📦" },
    rocket: { label: "火箭", icon: "🚀" },
    hook: { label: "弯刀", icon: "🪝" },
    cloth: { label: "披风", icon: "🧣" },
    coin: { label: "金币", icon: "🪙" },
    bomb: { label: "炸弹", icon: "💣" }
  };
  var STAKE_LEVELS = [3, 6, 9];
  var FRIENDS = [
    { id: "f-1", name: "热心船长", online: true },
    { id: "f-2", name: "海风小队", online: true },
    { id: "f-3", name: "迷雾侦察兵", online: true },
    { id: "f-4", name: "离线收藏家", online: false }
  ];
  var RECIPES = [
    { id: "recipe-a", result: 7000, ingredients: { crate: 1, rocket: 1, bomb: 1 } },
    { id: "recipe-b", result: 7000, ingredients: { crate: 1, hook: 1, cloth: 1 } },
    { id: "recipe-c", result: 7000, ingredients: { crate: 1, hook: 1, coin: 1 } },
    { id: "recipe-d", result: 7000, ingredients: { crate: 1, rocket: 1, cloth: 1, coin: 1, bomb: 1 } }
  ];
  var EVENT_LOG_LIMIT = 24;

  function createRng(seed) {
    var value = seed >>> 0;
    return function () {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function randomInt(rng, max) {
    return Math.floor(rng() * max);
  }

  function pickWeightedReward(stake, rng) {
    var table = [
      { id: "crate", weight: 24 },
      { id: "rocket", weight: 22 },
      { id: "hook", weight: 18 },
      { id: "cloth", weight: 16 },
      { id: "coin", weight: 14 },
      { id: "bomb", weight: 6 }
    ];
    var totalWeight = table.reduce(function (sum, entry) { return sum + entry.weight; }, 0);
    var roll = rng() * totalWeight;
    var current = 0;
    var rewardId = table[0].id;

    table.some(function (entry) {
      current += entry.weight;
      if (roll <= current) {
        rewardId = entry.id;
        return true;
      }
      return false;
    });

    return {
      id: rewardId,
      amount: rewardId === "coin" ? stake : 1
    };
  }

  function buildMap(seed, stake) {
    var rng = createRng(seed);
    var chests = [];
    var i;

    for (i = 0; i < 9; i += 1) {
      chests.push({
        id: "chest-" + (i + 1),
        opened: false,
        reward: pickWeightedReward(stake, rng)
      });
    }

    return {
      seed: seed,
      rewardPreview: buildPreview(chests),
      chests: chests
    };
  }

  function buildPreview(chests) {
    var seen = {};
    var preview = [];

    chests.forEach(function (chest) {
      if (!seen[chest.reward.id]) {
        seen[chest.reward.id] = true;
        preview.push(chest.reward.id);
      }
    });

    return preview;
  }

  function createInitialState() {
    var stakeIndex = 0;
    var seed = 1260;
    return {
      activeTab: "treasure",
      stakeIndex: stakeIndex,
      inventory: {
        keys: 36,
        bottles: 4,
        score: 0,
        crate: 0,
        rocket: 0,
        hook: 0,
        cloth: 0,
        coin: 0,
        bomb: 2
      },
      treasure: {
        map: buildMap(seed, STAKE_LEVELS[stakeIndex]),
        status: "ready",
        searchEndsAt: null
      },
      friends: FRIENDS.slice(),
      friendFilter: "",
      messages: [
        makeGiftMessage("热心船长", { id: "rocket", amount: 1 }),
        makeStealMessage("迷雾侦察兵", { id: "coin", amount: 1 }),
        makeStealMessage("海风小队", { id: "crate", amount: 1 })
      ],
      claimedToday: 1,
      giftsSentToday: 2,
      eventLog: ["藏宝图原型已载入，当前使用普通宝图。"],
      nextSeed: seed + 17
    };
  }

  function makeGiftMessage(sender, reward) {
    return {
      id: "msg-" + sender + "-" + reward.id + "-" + Date.now() + Math.random(),
      type: "gift",
      sender: sender,
      reward: reward,
      claimed: false
    };
  }

  function makeStealMessage(sender, reward) {
    return {
      id: "msg-" + sender + "-" + reward.id + "-" + Math.random(),
      type: "steal",
      sender: sender,
      reward: reward,
      claimed: true
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function getStakeCost(state) {
    return STAKE_LEVELS[state.stakeIndex];
  }

  function canOpenChest(state) {
    return state.treasure.status !== "searching" &&
      state.inventory.keys >= getStakeCost(state) &&
      state.treasure.map.chests.some(function (chest) { return !chest.opened; });
  }

  function hasOpenableChest(state) {
    return state.treasure.status !== "searching" &&
      state.treasure.map.chests.some(function (chest) { return !chest.opened; });
  }

  function addEvent(state, text) {
    state.eventLog.unshift(text);
    state.eventLog = state.eventLog.slice(0, EVENT_LOG_LIMIT);
  }

  function awardReward(inventory, reward) {
    inventory[reward.id] += reward.amount;
  }

  function markMapSearching(state) {
    state.treasure.status = "searching";
    state.treasure.searchEndsAt = Date.now() + SEARCH_DURATION_MS;
    addEvent(state, "宝图已被翻空，正在寻找新的藏宝图。");
  }

  function maybeFinishSearch(state) {
    if (state.treasure.status === "searching" && state.treasure.searchEndsAt !== null && Date.now() >= state.treasure.searchEndsAt) {
      state.treasure.map = buildMap(state.nextSeed, getStakeCost(state));
      state.nextSeed += 17;
      state.treasure.status = "ready";
      state.treasure.searchEndsAt = null;
      addEvent(state, "新的藏宝图已经找到。");
      injectFriendTheft(state);
    }
  }

  function injectFriendTheft(state) {
    var rng = createRng(state.nextSeed + 91);
    var friend = state.friends[randomInt(rng, state.friends.length)];
    var rewardIds = ["crate", "rocket", "coin"];
    var rewardId = rewardIds[randomInt(rng, rewardIds.length)];
    state.messages.unshift(makeStealMessage(friend.name, { id: rewardId, amount: 1 }));
    state.messages = state.messages.slice(0, EVENT_LOG_LIMIT);
  }

  function openChest(state, chestId) {
    var next = cloneState(state);
    var chest;

    maybeFinishSearch(next);
    if (!canOpenChest(next)) {
      return next;
    }

    chest = next.treasure.map.chests.find(function (entry) { return entry.id === chestId; });
    if (!chest || chest.opened) {
      return next;
    }

    chest.opened = true;
    next.inventory.keys -= getStakeCost(next);
    awardReward(next.inventory, chest.reward);
    addEvent(next, "打开 " + chest.id.replace("chest-", "宝箱 ") + "，获得 " + ITEM_DEFS[chest.reward.id].label + " x" + chest.reward.amount + "。");

    if (next.treasure.map.chests.every(function (entry) { return entry.opened; })) {
      markMapSearching(next);
    }

    return next;
  }

  function openRandomChest(state) {
    var next = cloneState(state);
    var unopened;

    maybeFinishSearch(next);
    if (!canOpenChest(next)) {
      return next;
    }

    unopened = next.treasure.map.chests.filter(function (entry) { return !entry.opened; });
    return openChest(next, unopened[0].id);
  }

  function cycleStake(state, direction) {
    var next = cloneState(state);
    var nextIndex = next.stakeIndex + direction;

    if (nextIndex < 0 || nextIndex >= STAKE_LEVELS.length) {
      return next;
    }

    next.stakeIndex = nextIndex;
    if (next.treasure.status !== "searching") {
      next.treasure.map = buildMap(next.nextSeed, getStakeCost(next));
      next.nextSeed += 17;
      addEvent(next, "切换宝图消耗至 " + getStakeCost(next) + " 把钥匙，并刷新了当前宝图。");
    } else {
      addEvent(next, "消耗调整为 " + getStakeCost(next) + " 把钥匙，将在新图生效。");
    }
    return next;
  }

  function refreshMap(state) {
    var next = cloneState(state);

    if (next.inventory.bottles <= 0) {
      addEvent(next, "漂流瓶不足，无法刷新藏宝图。");
      return next;
    }

    next.inventory.bottles -= 1;
    next.treasure.map = buildMap(next.nextSeed, getStakeCost(next));
    next.nextSeed += 17;
    next.treasure.status = "ready";
    next.treasure.searchEndsAt = null;
    addEvent(next, "使用漂流瓶刷新了一张新藏宝图。");
    return next;
  }

  function accelerateSearch(state) {
    var next = cloneState(state);

    maybeFinishSearch(next);
    if (next.treasure.status !== "searching") {
      addEvent(next, "当前已有可用藏宝图，无需加速。");
      return next;
    }

    next.treasure.searchEndsAt -= SPEED_UP_STEP_MS;
    addEvent(next, "寻找新图进度前进了 30 分钟。");
    maybeFinishSearch(next);
    return next;
  }

  function exchangeRecipe(state, recipeId) {
    var next = cloneState(state);
    var recipe = RECIPES.find(function (entry) { return entry.id === recipeId; });
    var ingredientIds;

    if (!recipe) {
      return next;
    }

    ingredientIds = Object.keys(recipe.ingredients);
    if (!ingredientIds.every(function (itemId) { return next.inventory[itemId] >= recipe.ingredients[itemId]; })) {
      addEvent(next, "材料不足，无法完成兑换。");
      return next;
    }

    ingredientIds.forEach(function (itemId) {
      next.inventory[itemId] -= recipe.ingredients[itemId];
    });
    next.inventory.score += recipe.result;
    addEvent(next, "完成一笔兑换，获得活动积分 " + recipe.result + "。");
    return next;
  }

  function setTab(state, tab) {
    var next = cloneState(state);
    next.activeTab = tab;
    maybeFinishSearch(next);
    return next;
  }

  function setFriendFilter(state, value) {
    var next = cloneState(state);
    next.friendFilter = value.trim().toLowerCase();
    return next;
  }

  function sendGift(state, friendId) {
    var next = cloneState(state);
    var friend = next.friends.find(function (entry) { return entry.id === friendId; });

    if (!friend) {
      return next;
    }
    if (next.giftsSentToday >= GIFT_LIMIT) {
      addEvent(next, "今天的赠送次数已经用完。");
      return next;
    }
    if (next.inventory.bomb <= 0) {
      addEvent(next, "炸弹库存不足，无法赠送。");
      return next;
    }

    next.inventory.bomb -= 1;
    next.giftsSentToday += 1;
    next.messages.unshift(makeStealMessage(friend.name, { id: "bomb", amount: 1 }));
    addEvent(next, "给 " + friend.name + " 赠送了炸弹 x1。");
    return next;
  }

  function claimMessageReward(state, messageId) {
    var next = cloneState(state);
    var message = next.messages.find(function (entry) { return entry.id === messageId; });

    if (!message || message.type !== "gift" || message.claimed) {
      return next;
    }
    if (next.claimedToday >= CLAIM_LIMIT) {
      addEvent(next, "今日领取次数已达上限。");
      return next;
    }

    message.claimed = true;
    next.claimedToday += 1;
    awardReward(next.inventory, message.reward);
    addEvent(next, "领取了来自 " + message.sender + " 的 " + ITEM_DEFS[message.reward.id].label + " x" + message.reward.amount + "。");
    return next;
  }

  function purchaseBundle(state) {
    var next = cloneState(state);
    next.inventory.keys += PURCHASE_BUNDLE.keys;
    next.inventory.bottles += PURCHASE_BUNDLE.bottles;
    addEvent(
      next,
      "支付 $" + PURCHASE_BUNDLE.price.toFixed(2) + " 购买补给礼包，获得钥匙 x" +
        PURCHASE_BUNDLE.keys + " 与漂流瓶 x" + PURCHASE_BUNDLE.bottles + "。"
    );
    return next;
  }

  function formatCountdown(state) {
    var remaining;
    var hours;
    var minutes;
    var seconds;

    if (state.treasure.status !== "searching" || state.treasure.searchEndsAt === null) {
      return "可立即寻宝";
    }

    remaining = Math.max(0, state.treasure.searchEndsAt - Date.now());
    hours = Math.floor(remaining / 3600000);
    minutes = Math.floor((remaining % 3600000) / 60000);
    seconds = Math.floor((remaining % 60000) / 1000);
    return pad(hours) + ":" + pad(minutes) + ":" + pad(seconds);
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function getStatusLabel(state) {
    if (state.treasure.status === "searching") {
      return "正在寻找新的藏宝图……";
    }
    if (canOpenChest(state)) {
      return "藏宝图已就绪";
    }
    if (state.inventory.keys < getStakeCost(state)) {
      return "钥匙不足";
    }
    return "等待开图";
  }

  function render(state, refs) {
    maybeFinishSearch(state);
    renderTabs(state, refs);
    renderTreasure(state, refs);
    renderExchange(state, refs);
    renderFriends(state, refs);
    renderMessages(state, refs);
  }

  function renderTabs(state, refs) {
    refs.tabs.forEach(function (button) {
      var isActive = button.getAttribute("data-tab") === state.activeTab;
      button.classList.toggle("is-active", isActive);
    });
    refs.panels.forEach(function (panel) {
      panel.classList.toggle("is-active", panel.id === "panel-" + state.activeTab);
    });
  }

  function renderTreasure(state, refs) {
    refs.rewardPreview.innerHTML = state.treasure.map.rewardPreview.map(function (itemId) {
      return '<article class="reward-chip"><span class="reward-icon">' + ITEM_DEFS[itemId].icon + '</span><strong>' + ITEM_DEFS[itemId].label + '</strong></article>';
    }).join("");

    refs.treasureBoard.innerHTML = state.treasure.map.chests.map(function (chest, index) {
      var classes = ["chest-card"];
      if (chest.opened) {
        classes.push("is-opened");
      }
      if (state.treasure.status === "searching") {
        classes.push("is-disabled");
      }
      return '' +
        '<button class="' + classes.join(" ") + '" type="button" data-chest-id="' + chest.id + '">' +
        '<span class="chest-slot">点位 ' + (index + 1) + '</span>' +
        '<span class="chest-icon">' + (chest.opened ? ITEM_DEFS[chest.reward.id].icon : "🧰") + '</span>' +
        '<p class="chest-title">' + (chest.opened ? ITEM_DEFS[chest.reward.id].label : "未开启宝箱") + '</p>' +
        '<p class="chest-result">' + (chest.opened ? "x" + chest.reward.amount : "点击开启") + '</p>' +
        '</button>';
    }).join("");

    refs.keysCount.textContent = String(state.inventory.keys);
    refs.bottleCount.textContent = String(state.inventory.bottles);
    refs.stakeText.textContent = getStakeCost(state) + " 把钥匙";
    refs.statusText.textContent = getStatusLabel(state);
    refs.countdownText.textContent = formatCountdown(state);
    refs.messageLine.textContent = state.eventLog[0];
    refs.openChestButton.disabled = !hasOpenableChest(state);
    refs.refreshMapButton.disabled = false;
    refs.accelerateButton.disabled = state.treasure.status !== "searching";
  }

  function renderExchange(state, refs) {
    refs.inventoryGrid.innerHTML = Object.keys(ITEM_DEFS).map(function (itemId) {
      return '' +
        '<article class="inventory-card">' +
        '<span class="inventory-icon">' + ITEM_DEFS[itemId].icon + '</span>' +
        '<strong>' + ITEM_DEFS[itemId].label + '</strong>' +
        '<p class="hint-text">库存 ' + state.inventory[itemId] + '</p>' +
        '</article>';
    }).concat([
      '<article class="inventory-card"><span class="inventory-icon">⭐</span><strong>活动积分</strong><p class="hint-text">' + state.inventory.score + '</p></article>'
    ]).join("");

    refs.giftRemaining.textContent = String(GIFT_LIMIT - state.giftsSentToday);
    refs.recipesList.innerHTML = RECIPES.map(function (recipe) {
      var canCraft = Object.keys(recipe.ingredients).every(function (itemId) {
        return state.inventory[itemId] >= recipe.ingredients[itemId];
      });
      return '' +
        '<article class="recipe-card">' +
        '<div class="recipe-row">' +
        '<div>' +
        '<h3>兑换 ' + recipe.result + ' 积分</h3>' +
        '<div class="recipe-ingredients">' +
        Object.keys(recipe.ingredients).map(function (itemId) {
          return '<span class="item-pill">' + ITEM_DEFS[itemId].icon + ' ' + ITEM_DEFS[itemId].label + ' x' + recipe.ingredients[itemId] + '</span>';
        }).join("") +
        '</div>' +
        '</div>' +
        '<button class="recipe-button" type="button" data-recipe-id="' + recipe.id + '"' + (canCraft ? "" : " disabled") + '>兑换</button>' +
        '</div>' +
        '</article>';
    }).join("");
  }

  function renderFriends(state, refs) {
    var filteredFriends = state.friends.filter(function (friend) {
      return !state.friendFilter || friend.name.toLowerCase().indexOf(state.friendFilter) !== -1;
    });

    refs.friendsList.innerHTML = filteredFriends.map(function (friend) {
      return '' +
        '<article class="friend-card' + (friend.online ? "" : " is-offline") + '">' +
        '<div class="friend-row">' +
        '<div>' +
        '<h3>' + friend.name + '</h3>' +
        '<div class="friend-meta">' +
        '<span class="item-pill">' + (friend.online ? "在线" : "离线") + '</span>' +
        '<span class="item-pill">可赠送炸弹</span>' +
        '</div>' +
        '</div>' +
        '<button class="friend-action" type="button" data-friend-id="' + friend.id + '"' + (state.inventory.bomb <= 0 || state.giftsSentToday >= GIFT_LIMIT ? " disabled" : "") + '>赠送炸弹</button>' +
        '</div>' +
        '</article>';
    }).join("") || '<article class="friend-card"><p class="message-line">没有匹配到好友。</p></article>';
  }

  function renderMessages(state, refs) {
    refs.claimRemaining.textContent = String(CLAIM_LIMIT - state.claimedToday);
    refs.messagesList.innerHTML = state.messages.map(function (message) {
      if (message.type === "gift") {
        return '' +
          '<article class="message-card">' +
          '<div class="message-row">' +
          '<div>' +
          '<h3>' + message.sender + ' 送来了礼物</h3>' +
          '<div class="message-meta"><span class="item-pill">' + ITEM_DEFS[message.reward.id].icon + ' ' + ITEM_DEFS[message.reward.id].label + ' x' + message.reward.amount + '</span></div>' +
          '</div>' +
          '<button class="claim-button" type="button" data-message-id="' + message.id + '"' + (message.claimed || state.claimedToday >= CLAIM_LIMIT ? " disabled" : "") + '>' + (message.claimed ? "已领取" : "领取") + '</button>' +
          '</div>' +
          '</article>';
      }

      return '' +
        '<article class="message-card">' +
        '<div class="message-row">' +
        '<div>' +
        '<h3>' + message.sender + ' 从你的宝图中拿走了宝物</h3>' +
        '<div class="message-meta"><span class="item-pill">' + ITEM_DEFS[message.reward.id].icon + ' ' + ITEM_DEFS[message.reward.id].label + ' x' + message.reward.amount + '</span></div>' +
        '</div>' +
        '<span class="item-pill">记录</span>' +
        '</div>' +
        '</article>';
    }).join("");
  }

  function createRefs() {
    return {
      tabs: Array.prototype.slice.call(document.querySelectorAll(".tab")),
      panels: Array.prototype.slice.call(document.querySelectorAll(".panel")),
      rewardPreview: document.getElementById("reward-preview"),
      treasureBoard: document.getElementById("treasure-board"),
      keysCount: document.getElementById("keys-count"),
      bottleCount: document.getElementById("bottle-count"),
      stakeText: document.getElementById("stake-text"),
      statusText: document.getElementById("status-text"),
      countdownText: document.getElementById("countdown-text"),
      messageLine: document.getElementById("treasure-message"),
      openChestButton: document.getElementById("open-chest-button"),
      refreshMapButton: document.getElementById("refresh-map-button"),
      accelerateButton: document.getElementById("accelerate-button"),
      inventoryGrid: document.getElementById("inventory-grid"),
      recipesList: document.getElementById("recipes-list"),
      friendsList: document.getElementById("friends-list"),
      friendSearch: document.getElementById("friend-search"),
      messagesList: document.getElementById("messages-list"),
      claimRemaining: document.getElementById("claim-remaining"),
      giftRemaining: document.getElementById("gift-remaining"),
      helpDialog: document.getElementById("help-dialog"),
      purchaseDialog: document.getElementById("purchase-dialog"),
      purchaseCopy: document.getElementById("purchase-copy"),
      purchaseConfirm: document.getElementById("purchase-confirm")
    };
  }

  function startApp() {
    var refs = createRefs();
    var state = createInitialState();
    var pendingPurchaseAction = null;
    var isCompletingPurchase = false;

    function sync() {
      render(state, refs);
    }

    function openPurchaseDialog(type) {
      pendingPurchaseAction = type;
      if (type === "keys") {
        refs.purchaseCopy.textContent = "钥匙不足，支付后可立即补充 20 个钥匙和 2 个漂流瓶，并继续开宝箱。";
      } else {
        refs.purchaseCopy.textContent = "漂流瓶不足，支付后可立即补充 20 个钥匙和 2 个漂流瓶，并继续刷新藏宝图。";
      }
      refs.purchaseDialog.showModal();
    }

    function continuePendingAction() {
      if (pendingPurchaseAction === "keys") {
        state = openRandomChest(state);
      } else if (pendingPurchaseAction === "bottles") {
        state = refreshMap(state);
      }
      pendingPurchaseAction = null;
    }

    refs.tabs.forEach(function (button) {
      button.addEventListener("click", function () {
        state = setTab(state, button.getAttribute("data-tab"));
        sync();
      });
    });

    document.getElementById("help-button").addEventListener("click", function () {
      refs.helpDialog.showModal();
    });

    document.getElementById("searching-log-button").addEventListener("click", function () {
      state = setTab(state, "messages");
      sync();
    });

    refs.openChestButton.addEventListener("click", function () {
      if (state.inventory.keys < getStakeCost(state) && hasOpenableChest(state)) {
        openPurchaseDialog("keys");
        return;
      }
      state = openRandomChest(state);
      sync();
    });

    refs.treasureBoard.addEventListener("click", function (event) {
      var target = event.target.closest("[data-chest-id]");
      if (!target) {
        return;
      }
      if (state.inventory.keys < getStakeCost(state) && hasOpenableChest(state)) {
        openPurchaseDialog("keys");
        return;
      }
      state = openChest(state, target.getAttribute("data-chest-id"));
      sync();
    });

    document.getElementById("refresh-map-button").addEventListener("click", function () {
      if (state.inventory.bottles <= 0) {
        openPurchaseDialog("bottles");
        return;
      }
      state = refreshMap(state);
      sync();
    });

    document.getElementById("accelerate-button").addEventListener("click", function () {
      state = accelerateSearch(state);
      sync();
    });

    document.getElementById("stake-prev").addEventListener("click", function () {
      state = cycleStake(state, -1);
      sync();
    });

    document.getElementById("stake-next").addEventListener("click", function () {
      state = cycleStake(state, 1);
      sync();
    });

    refs.recipesList.addEventListener("click", function (event) {
      var target = event.target.closest("[data-recipe-id]");
      if (!target) {
        return;
      }
      state = exchangeRecipe(state, target.getAttribute("data-recipe-id"));
      sync();
    });

    refs.friendSearch.addEventListener("input", function () {
      state = setFriendFilter(state, refs.friendSearch.value);
      sync();
    });

    refs.friendsList.addEventListener("click", function (event) {
      var target = event.target.closest("[data-friend-id]");
      if (!target) {
        return;
      }
      state = sendGift(state, target.getAttribute("data-friend-id"));
      sync();
    });

    refs.messagesList.addEventListener("click", function (event) {
      var target = event.target.closest("[data-message-id]");
      if (!target) {
        return;
      }
      state = claimMessageReward(state, target.getAttribute("data-message-id"));
      sync();
    });

    refs.purchaseConfirm.addEventListener("click", function () {
      isCompletingPurchase = true;
      state = purchaseBundle(state);
      refs.purchaseDialog.close();
      continuePendingAction();
      isCompletingPurchase = false;
      sync();
    });

    refs.purchaseDialog.addEventListener("close", function () {
      if (!refs.purchaseDialog.open && !isCompletingPurchase) {
        pendingPurchaseAction = null;
      }
    });

    window.setInterval(function () {
      if (state.treasure.status === "searching") {
        state = cloneState(state);
        maybeFinishSearch(state);
        sync();
      }
    }, 1000);

    sync();
  }

  window.TreasureMapGame = {
    ITEM_DEFS: ITEM_DEFS,
    STAKE_LEVELS: STAKE_LEVELS,
    RECIPES: RECIPES,
    buildMap: buildMap,
    canOpenChest: canOpenChest,
    claimMessageReward: claimMessageReward,
    createInitialState: createInitialState,
    cycleStake: cycleStake,
    exchangeRecipe: exchangeRecipe,
    openChest: openChest,
    openRandomChest: openRandomChest,
    refreshMap: refreshMap,
    sendGift: sendGift,
    purchaseBundle: purchaseBundle,
    setFriendFilter: setFriendFilter,
    setTab: setTab
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startApp);
  } else {
    startApp();
  }
})();
