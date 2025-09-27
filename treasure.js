//三场景·异步寻宝游戏
//功能：玩家通过3个场景收集地图碎片，途中可能遭遇守卫、获得技能或奖励，最终找到宝藏。

(function(){
  // 工具函数
  const sleep = (ms)=> new Promise(r=>setTimeout(r, ms));   // 延时函数（异步等待）
  const $ = (sel)=> document.querySelector(sel);            // DOM 选择器
  const logBox = $("#log");                                 // 日志面板
  const toast = $("#toast");                                // 顶部提示

  // 向日志区域输出文字
  function log(msg, cls=""){
    const p = document.createElement("p");
    const t = new Date().toLocaleTimeString([], {hour12:false});
    p.innerHTML = `<span class="time">[${t}]</span> ${msg}`;
    if(cls) p.classList.add(cls); // ok/warn/err 三种样式
    logBox.appendChild(p);
    logBox.scrollTop = logBox.scrollHeight;
  }

  // 短时弹出提示
  function say(text){
    toast.textContent = text;
    toast.classList.add("show");
    setTimeout(()=> toast.classList.remove("show"), 1600);
  }

  // 随机数/概率工具
  function randInt(a,b){ return Math.floor(Math.random()*(b-a+1))+a; }
  function chance(p){ return Math.random() < p; }

  // 路线动画
  const path = $("#route");
  const hero = $("#hero");
  const ping = $("#ping");

  // 根据路径比例 t 定位角色
  function pointAt(t){
    const len = path.getTotalLength();
    const pt = path.getPointAtLength(t * len);
    hero.style.left = pt.x + "px"; hero.style.top = pt.y + "px";
    ping.style.left = pt.x + "px"; ping.style.top = pt.y + "px";
  }
  // 移动角色到路径比例 tEnd
  async function travelTo(tEnd, ms=1200){
    const len = path.getTotalLength();
    const t0 = travelTo.tLast || 0;
    const t1 = tEnd;
    return new Promise(resolve=>{
      const start = performance.now();
      function tick(now){
        const p = Math.min(1, (now-start)/ms);
        // ease-out 曲线
        const te = t0 + (t1 - t0) * (1 - Math.pow(1-p, 2));
        const pt = path.getPointAtLength(te * len);
        hero.style.left = pt.x + "px"; hero.style.top = pt.y + "px";
        ping.style.left = pt.x + "px"; ping.style.top = pt.y + "px";
        if(p<1) requestAnimationFrame(tick); else{ travelTo.tLast = t1; resolve(); }
      }
      requestAnimationFrame(tick);
    });
  }
  function resetTravel(){ travelTo.tLast = 0; pointAt(0); }

  // 交互选择面板
  const choicePanel = $("#choicePanel");
  // 显示选择按钮，返回玩家选择
  function awaitChoice(title, options){
    return new Promise((resolve)=>{
      choicePanel.innerHTML = "";
      const box = document.createElement("div");
      box.className = "choice-box";
      box.innerHTML = `<div class="choice-title">${title}</div>`;
      const list = document.createElement("div");
      list.className = "choice-list";
      options.forEach(opt=>{
        const btn = document.createElement("button");
        btn.className = "choice";
        btn.textContent = opt.label;
        btn.addEventListener("click", ()=>{
          choicePanel.classList.remove("show");
          resolve(opt.value);
        });
        list.appendChild(btn);
      });
      box.appendChild(list);
      choicePanel.appendChild(box);
      choicePanel.classList.add("show");
    });
  }

  // 场景数据
  const SCENES = [
    { id:"library", name:"古老图书馆", t:0.18,
      task: "解读残卷密码阵", guard:"巡夜守卫",
      loot:["烟雾弹","临时护盾","复活甲","疾跑"],
      fragment:"地图碎片 I"
    },
    { id:"harbor", name:"港口·星象台", t:0.5,
      task: "校准星盘", guard:"港卫队长",
      loot:["烟雾弹","临时护盾","疾跑"],
      fragment:"地图碎片 II"
    },
    { id:"jungle", name:"雨林遗迹", t:0.82,
      task: "石像谜题", guard:"遗迹猎人",
      loot:["临时护盾","复活甲","疾跑"],
      fragment:"地图碎片 III"
    }
  ];

  // 游戏状态
  const state = {
    hp: 3,             // 生命值
    revives: 0,        // 复活甲数量
    skills: [],        // 技能背包
    fragments: [],     // 地图碎片
    skipAnim: false
  };
  function resetState(){
    state.hp = 3; state.revives = 0; state.skills = []; state.fragments = [];
  }
  function updateHUD(){
    const hud = $("#hudInv");
    hud.innerHTML = `
      <div class="hud-chip">❤️ 生命：${state.hp}</div>
      <div class="hud-chip">🧩 碎片：${state.fragments.length}/3</div>
      <div class="hud-chip">🎒 技能：${state.skills.join("、") || "—"}</div>
      <div class="hud-chip">🛡️ 复活甲：${state.revives}</div>
    `;
  }

  // 掉落与受伤
  // 随机奖励
  function addLootRandomly(choices){
    const pool = choices.slice();
    const count = chance(0.5)? 2 : 1; // 可能掉落 1~2 个
    const got = [];
    for(let i=0;i<count;i++){
      if(pool.length===0) break;
      const idx = randInt(0, pool.length-1);
      got.push(pool[idx]); pool.splice(idx,1);
    }
    got.forEach(x=>{
      if(x==="复活甲") state.revives += 1;
      else state.skills.push(x);
    });
    if(got.length>0) log(`🎁 获得奖励：${got.join("、")}`, "ok");
  }
  // 扣血逻辑
  function damage(n=1){
    if(state.skills.includes("临时护盾")){
      log("🛡️ 护盾抵消了伤害", "ok");
      state.skills = state.skills.filter(s=> s!=="临时护盾");
      return;
    }
    state.hp -= n;
    log(`💥 受到伤害 -${n}，剩余生命：${state.hp}`, state.hp>0? "warn":"err");
    if(state.hp<=0 && state.revives>0){
      state.revives -= 1; state.hp = 2;
      log("✨ 复活甲生效！恢复生命。", "ok");
    }
  }

  // 守卫事件
  async function guardEncounter(sceneName, guardName){
    log(`⚠️ 守卫出现（${sceneName} · ${guardName}）！`,"warn");
    while(true){
      updateHUD();
      // 可选操作：战斗/逃跑/技能
      const actions = [{label:"正面交锋", value:"fight"},
                       {label:"逃跑", value:"run"}];
      if(state.skills.includes("烟雾弹")) actions.unshift({label:"烟雾弹", value:"smoke"});
      if(state.skills.includes("疾跑")) actions.unshift({label:"疾跑", value:"dash"});
      const choice = await awaitChoice("守卫拦截，你的选择？", actions);
      if(choice==="smoke"){
        log("💨 使用烟雾弹成功脱身","ok");
        state.skills = state.skills.filter(s=> s!=="烟雾弹");
        return true;
      }else if(choice==="dash"){
        log("🏃 疾跑突围…");
        state.skills = state.skills.filter(s=> s!=="疾跑");
        if(chance(0.75)){ log("✅ 甩开守卫","ok"); return true; }
        else{ log("❌ 被追上","warn"); damage(1); if(state.hp<=0) return false; }
      }else if(choice==="run"){
        log("🔁 转身逃跑，触发追击");
        const escaped = await chaseMiniGame();
        if(escaped){ log("✅ 成功甩尾","ok"); return true; }
        else{ log("❌ 追击失败","warn"); damage(1); if(state.hp<=0) return false; }
      }else{ // fight
        log("⚔️ 迎战！");
        const r = Math.random();
        if(r < 0.2){ log("✅ 胜出","ok"); return true; }
        else if(r < 0.7){ log("🤜 受伤","warn"); damage(1); if(state.hp<=0) return false; }
        else{ log("↺ 僵持…","warn"); }
      }
    }
  }

  // 追击小游戏
  async function chaseMiniGame(){
    let shieldTemp = state.skills.includes("临时护盾");
    for(let i=1;i<=3;i++){
      say(`追击第 ${i} 阶段…`);
      await sleep(500);
      const bonus = state.skills.includes("疾跑")? 0.2 : 0;
      if(Math.random() < 0.6 + bonus){ log(`阶段 ${i}：拉开距离`,"ok"); }
      else{
        log(`阶段 ${i}：被逼近`,"warn");
        if(shieldTemp){ log("护盾抵消伤害","ok"); shieldTemp=false; }
        else damage(1);
        if(state.hp<=0) return false;
      }
    }
    return true;
  }

  // 场景任务
  async function doTask(scene){
    log(`🧭 任务：${scene.task}`);
    switch(scene.id){
      case "library": {
        say("观察残卷符号…");
        await sleep(900);
        if(chance(0.8)){ log("📜 成功解读","ok"); }
        else{ log("📜 解读失败，触发铃声","warn"); const ok = await guardEncounter(scene.name, scene.guard); if(!ok) return false; }
        break;
      }
      case "harbor": {
        log("⚓ 校准星盘…");
        const syncStar = (async()=>{ await sleep(800); return chance(0.85); })();
        const setAngle = (async()=>{ await sleep(900); return chance(0.85); })();
        const [ok1, ok2] = await Promise.all([syncStar, setAngle]);
        if(ok1 && ok2) log("🛰️ 校准完成","ok");
        else{ log("🛰️ 校准失败","warn"); const ok = await guardEncounter(scene.name, scene.guard); if(!ok) return false; }
        break;
      }
      case "jungle": {
        const riddles = [
          ["胡子不多两边翘，开口总说妙妙妙，黑夜巡逻眼似灯，日里白天睡大觉.","猫"],
          ["坐也是坐，立也是坐，行也是坐，卧也是坐.","青蛙"],
          ["脱了红袍子，是个白胖子，去了白胖子，剩个黑丸子.","荔枝"]
        ];
        const [q,a] = riddles[randInt(0, riddles.length-1)];
        log(`🗿 谜题：${q}`);
        await sleep(700);
        if(chance(0.8)){ log(`✅ 解答正确（${a}）`,"ok"); }
        else{ log("❌ 回答错误，触发机关","warn"); damage(1); if(state.hp<=0) return false; }
        break;
      }
    }
    addLootRandomly(scene.loot); // 奖励
    return true;
  }

  // 地图碎片与最终宝藏
  function addFragment(text){
    state.fragments.push(text);
    log(`🧩 获得碎片：${text}`, "ok");
    updateHUD();
  }
  function allFragmentsReady(){ return state.fragments.length>=3; }

  async function revealTreasure(){
    say("拼接碎片…");
    await sleep(800);
    log("🗺️ 三张碎片拼成完整地图，指向天阶神庙","ok");
    await sleep(600);
    const ok = await guardEncounter("天阶神庙", "最终守卫");
    if(!ok) return false;
    await sleep(600);
    if(chance(0.15)){ log("😱 最终机关触发","warn"); damage(1); if(state.hp<=0) return false; }
    await sleep(600);
    log("📦 找到古老的宝箱","ok");
    await sleep(600);
    log("💎 获得传说中的葵花宝典","ok");
    say("宝物到手 ✨");
    return true;
  }

  // 主循环
  async function run(skipAnim=false){
    state.skipAnim = skipAnim;
    resetState(); updateHUD(); resetTravel();
    log("—— 新的旅程开始 ——");
    say("目标：收集三张碎片");
    for(let i=0;i<SCENES.length;i++){
      const s = SCENES[i];
      if(!skipAnim) await travelTo(s.t, 1400);
      log(`抵达：${s.name}`);
      const okTask = await doTask(s);
      if(!okTask) return;
      if(chance(0.35)){ const ok = await guardEncounter(s.name, s.guard); if(!ok) return; }
      addFragment(s.fragment);
      if(state.hp<=0) return;
    }
    if(allFragmentsReady()){
      if(!skipAnim) await travelTo(1.0, 1400);
      await revealTreasure();
    }
  }

  // 事件绑定
  $("#btnStart").addEventListener("click", ()=> run(false));
  $("#btnSkip").addEventListener("click", ()=> run(true));
  pointAt(0); updateHUD();
})();
