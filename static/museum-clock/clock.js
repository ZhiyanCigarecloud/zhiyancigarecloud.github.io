(function () {
      // ================= 5x7 像素数字点阵（严格匹配原图暖米色 #E8E1C5） =================
      const PIXEL_FONT = {
        '0': [
          '01110',
          '11011',
          '11011',
          '11011',
          '11011',
          '11011',
          '01110'
        ],
        '1': [
          '00110',
          '01110',
          '00110',
          '00110',
          '00110',
          '00110',
          '01111'
        ],
        '2': [
          '01110',
          '11011',
          '00011',
          '00110',
          '01100',
          '11000',
          '11111'
        ],
        '3': [
          '01110',
          '11011',
          '00011',
          '00110',
          '00011',
          '11011',
          '01110'
        ],
        '4': [
          '00110',
          '01110',
          '11010',
          '11010',
          '11111',
          '00010',
          '00010'
        ],
        '5': [
          '11111',
          '11000',
          '11110',
          '00011',
          '00011',
          '11011',
          '01110'
        ],
        '6': [
          '01110',
          '11000',
          '11110',
          '11011',
          '11011',
          '11011',
          '01110'
        ],
        '7': [
          '11111',
          '11011',
          '00011',
          '00110',
          '01100',
          '01100',
          '01100'
        ],
        '8': [
          '01110',
          '11011',
          '11011',
          '01110',
          '11011',
          '11011',
          '01110'
        ],
        '9': [
          '01110',
          '11011',
          '11011',
          '01111',
          '00011',
          '00011',
          '01110'
        ],
        ':': [
          '000',
          '010',
          '010',
          '000',
          '010',
          '010',
          '000'
        ]
      };

      const STORAGE_KEY = 'pixel_dino_custom_motion_v2';

      const MODES = {
        focus: { label: '专注', minutes: 25, color: '#6CA8FF' },
        exam: {label:'模拟考试', minutes:120, color:'#ffdb91'},
        short: { label: '短休', minutes: 5,  color: '#9DE085' },
      };

      let currentMode = 'focus';
      let totalSeconds = MODES.focus.minutes * 60;
      let remainingSeconds = totalSeconds;
      let isRunning = false;
      let isAlerting = false;
      let soundEnabled = true;
      let timerId = null;
      let audioCtx = null;

      // ================= DOM 元素 =================
      const artStage = document.getElementById('art-stage');
      const artImage = document.getElementById('art-image'); const original=artImage.src;
      const timerMask = document.getElementById('timer-mask');
      const pixelClockSvg = document.getElementById('pixel-clock');
      const fallbackBox = document.getElementById('fallback-box');
      const btnFallbackUpload = document.getElementById('btn-fallback-upload');
      const progressFill = document.getElementById('progress-fill');
      const btnToggle = document.getElementById('btn-toggle');
      const btnReset = document.getElementById('btn-reset');
      const btnSound = document.getElementById('btn-sound');
      const iconSoundOn = document.getElementById('icon-sound-on');
      const iconSoundOff = document.getElementById('icon-sound-off');
      const fileInput = document.getElementById('file-input');
      const toggleMask = document.getElementById('toggle-mask');
      const modePills = document.querySelectorAll('.mode-pill');

      // ================= 像素倒计时 SVG 渲染 =================
      function formatTime(sec) {
        if(currentMode==='exam')return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':');
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      }

      function renderPixelClock(timeStr) {
        const svgNS = 'http://www.w3.org/2000/svg';
        const color = isAlerting ? '#F5A3A6' : '#E8E1C5';
        let xOffset = 0;
        const rects = [];

        for (let i = 0; i < timeStr.length; i++) {
          const ch = timeStr[i];
          const grid = PIXEL_FONT[ch] || PIXEL_FONT['0'];
          const charWidth = grid[0].length;

          for (let row = 0; row < grid.length; row++) {
            for (let col = 0; col < charWidth; col++) {
              if (grid[row][col] === '1') {
                const rect = document.createElementNS(svgNS, 'rect');
                rect.setAttribute('x', xOffset + col);
                rect.setAttribute('y', row);
                rect.setAttribute('width', '1');
                rect.setAttribute('height', '1');
                rect.setAttribute('fill', color);
                rects.push(rect);
              }
            }
          }
          xOffset += charWidth + 1;
        }

        const totalWidth = Math.max(1, xOffset - 1);
        pixelClockSvg.setAttribute('viewBox', `0 0 ${totalWidth} 7`);
        pixelClockSvg.replaceChildren(...rects);
      }

      // ================= Web Audio API 柔和提示音 =================
      function playGentleChime() {
        if (!soundEnabled) return;
        try {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (!audioCtx) {
            audioCtx = new AudioContextClass();
          }
          if (audioCtx.state === 'suspended') {
            audioCtx.resume();
          }

          const now = audioCtx.currentTime;
          const notes = [523.25, 659.25, 783.99];

          notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + idx * 0.18);

            gain.gain.setValueAtTime(0.0001, now + idx * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.32, now + idx * 0.18 + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 1.1);

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            osc.start(now + idx * 0.18);
            osc.stop(now + idx * 0.18 + 1.15);
          });
        } catch (err) {
          // 忽略浏览器音频自动播放限制
        }
      }

      // ================= 界面更新 =================

const deck=document.querySelector('#deck');

const el=id=>document.getElementById(id),slot=el('slot');
let opened=false;
function cover(rest){el('cover').src=rest?'rest-e69ca135fe.jpg':'focus-a7acd0ae5e.jpg'}

const order={"focus":[3407057564,2740483594,3359483559,3401108000,3411966374,1345353903,1449790487,1375868480,2095076041,2736679170,385341,2128096788,2728468840,538495990,1397664735,3346417772,1403772719,1408761928,536341334,22664748,2096450005,1861779056,3329080303,1858143880,107812,107824,2113820733,2132780053],"short":[1917184046,2135800349,2033894267,2124214385,569283856,1428467090,515822311,1362127500,2019485761,1864711124,1367377469,1438791760,463840567,1427368324,1945799550,1899535220,1390066400,1449511718,1418377409,1446233321,1939439736,1832406683,29737636,1383130983,1355849885,1419348233,1501937220,1841580423,1872144190,1897503525,509531501,1878775440,504265516,504264384,1822663746,1918820404,1296583093,1419437430,522529335,546884922,532940294,489770401,1397022510,431080994,429450286,41650327,516320239,496298365,1405226980,1377539785,1839148067,1383129020,1960037311,529824595,1326388446,1351782951,864100634,863489801,863489756,1443160775,569298442,1833533525,520458610,1438791237,431534614,1390804762,1410652250,503127087,569286810,1438791752,1438794194,511920515,453185313,569309261,1299550142,401386194,431534088,1297742755,1314706669,448706058,466795765,34167252,1817177864,515803186,400581095,1373220950,461518999,477332459,406346397,448316420,444269604,1386093962,520461609,1470100782,399341011,27876384,1425924132,1330166722,524152379,1499622126,1499618655,400579097,520461592,36308671,34229989,401249752,424474879,863515792,1331661378,1331661379,424477834,1381745587,429261487,34167250,506092362,462523146,403136199,1848898015,546686135,519049349,413812214,431357743,1405018736,418602864,1406016562,1293953826,493663278,511920214,452601694,1410652092,1405068931,1336871605,428642573,518076142,518077167,1410653036,406730235,507794628,493663280,508319646,522529321,462516171]},pos={focus:0,short:0};

const durations={"107812":237800,"107824":204253,"385341":361013,"22664748":425533,"27876384":236918,"29737636":216033,"34167250":281730,"34167252":241789,"34229989":253479,"36308671":304669,"41650327":260598,"399341011":221701,"400579097":259000,"400581095":286342,"401249752":327000,"401386194":157727,"403136199":218244,"406346397":219454,"406730235":289518,"413812214":155939,"418602864":384000,"424474879":248842,"424477834":304732,"428642573":222260,"429261487":166956,"429450286":228832,"431080994":322951,"431357743":268806,"431534088":201459,"431534614":261381,"444269604":205609,"448316420":234710,"448706058":275857,"452601694":260571,"453185313":194219,"461518999":236634,"462516171":226285,"462523146":205317,"463840567":288000,"466795765":277685,"477332459":214426,"489770401":204705,"493663278":284010,"493663280":281208,"496298365":235000,"503127087":273738,"504264384":277894,"504265516":206811,"506092362":230000,"507794628":240094,"508319646":348449,"509531501":258370,"511920214":264015,"511920515":253492,"515803186":234705,"515822311":257142,"516320239":214221,"518076142":277512,"518077167":329209,"519049349":268235,"520458610":243786,"520461592":254746,"520461609":236727,"522529321":300521,"522529335":221250,"524152379":260608,"529824595":214632,"532940294":227142,"536341334":271493,"538495990":206027,"546686135":246994,"546884922":203134,"569283856":214000,"569286810":233600,"569298442":198571,"569309261":200687,"863489756":192235,"863489801":352727,"863515792":439846,"864100634":310173,"1293953826":288000,"1296583093":328000,"1297742755":236331,"1299550142":240000,"1314706669":244683,"1326388446":204214,"1330166722":260562,"1331661378":297639,"1331661379":328005,"1336871605":207333,"1345353903":232549,"1351782951":196571,"1355849885":207567,"1362127500":240625,"1367377469":208013,"1373220950":355831,"1375868480":175596,"1377539785":220363,"1381745587":280000,"1383129020":226285,"1383130983":170000,"1386093962":196231,"1390066400":150283,"1390804762":240461,"1397022510":250786,"1397664735":168519,"1403772719":141296,"1405018736":331776,"1405068931":203221,"1405226980":244000,"1406016562":189272,"1408761928":215968,"1410652092":250434,"1410652250":227213,"1410653036":268235,"1418377409":220000,"1419348233":278952,"1419437430":212571,"1425924132":351059,"1427368324":218317,"1428467090":135498,"1438791237":210050,"1438791752":201273,"1438791760":246000,"1438794194":238132,"1443160775":205714,"1446233321":207374,"1449511718":229714,"1449790487":268930,"1470100782":208626,"1499618655":171369,"1499622126":125333,"1501937220":261140,"1817177864":210461,"1822663746":391111,"1832406683":245778,"1833533525":204705,"1839148067":178235,"1841580423":321678,"1848898015":288004,"1858143880":253906,"1861779056":293244,"1864711124":198666,"1872144190":216146,"1878775440":231120,"1897503525":220000,"1899535220":220705,"1917184046":209606,"1918820404":211155,"1939439736":230571,"1945799550":214400,"1960037311":210218,"2019485761":208000,"2033894267":222562,"2095076041":277808,"2096450005":277642,"2113820733":230176,"2124214385":156779,"2128096788":201600,"2132780053":296162,"2135800349":192726,"2728468840":258198,"2736679170":228111,"2740483594":223920,"3329080303":155397,"3346417772":341583,"3359483559":311951,"3401108000":146448,"3407057564":236574,"3411966374":325994};
let advance=false,advanceTimer;
// Local lifecycle diagnostics only. An iframe load does not prove audio playback.
const events=[];
function logPlayer(reason){
 events.push({at:new Date().toISOString(),reason,mode:currentMode,index:pos[currentMode],
   hidden:document.hidden,online:navigator.onLine,advance});
 if(events.length>40)events.shift();
}
window.clockDiagnostics=()=>events.map(event=>({...event}));
for(const event of ['offline','online','pageshow','pagehide'])
 window.addEventListener(event,()=>logPlayer(event));
document.addEventListener('visibilitychange',()=>logPlayer('visibility'));


let sessionEnd=0,endTimer=null;
function finishIfDue(){
 if(!isRunning || Date.now()<sessionEnd)return false;
 logPlayer('timer-expired');
 remainingSeconds=0;
 stopTimer();
 clearTimeout(advanceTimer);
 setAdvance(false);
 slot.replaceChildren();
 expand(false);
 isAlerting=true;
 updateUI();
 playGentleChime();
 return true;
}
function tick(){
 if(!isRunning||finishIfDue())return;
 const left=Math.ceil((sessionEnd-Date.now())/1000);
 if(left!==remainingSeconds){remainingSeconds=left;updateUI()}
}
// Resume events reconcile only the Pomodoro, never advance a song.
for(const event of ['visibilitychange','resume'])document.addEventListener(event,tick);
for(const event of ['pageshow','focus','online'])window.addEventListener(event,tick);
function scheduleTrack(frame){
 clearTimeout(advanceTimer);
 if(!advance||!frame||!frame.dataset.ready||frame!==slot.firstChild)return;
 const delay=durations[order[currentMode][pos[currentMode]]]+5000;
 if(!Number.isFinite(delay))return;
 const due=Date.now()+delay;
 advanceTimer=setTimeout(()=>{
   if(!advance||frame!==slot.firstChild||finishIfDue())return;
   // Do not catch up after suspension or an offline interval.
   if(!navigator.onLine||Math.abs(Date.now()-due)>3000){logPlayer('advance-cancelled');setAdvance(false);return}
   const show=opened;
   logPlayer('duration-advance');skip(1);
   if(!show)expand(false);
 },delay);
}
function setAdvance(value){
 if(advance!==value)logPlayer(value?'advance-enabled':'advance-disabled');
 advance=value;
 el('advance').textContent='按时长切歌 · '+(value?'开':'关');
 el('advance').setAttribute('aria-pressed',String(value));
 scheduleTrack(slot.firstChild);
}
el('advance').onclick=()=>setAdvance(!advance);
window.addEventListener('offline',()=>setAdvance(false));
function navUI(){
 const m=currentMode,i=pos[m],n=order[m].length;
 el('nav').hidden=!opened;
 const sel=document.createElement('select');sel.setAttribute('aria-label','选择曲目序号');sel.style='color:inherit;background:transparent;border:0;max-width:100%;font:inherit';
 order[m].forEach((id,j)=>sel.add(new Option('第 '+(j+1)+' / '+n+' 首',String(j))));
 sel.value=String(i);sel.onchange=()=>selectSong(Number(sel.value));
 el('now').replaceChildren(sel)
}
function selectSong(i){
 if(i===pos[currentMode]&&slot.firstChild)return;
 clearTimeout(advanceTimer);pos[currentMode]=i;logPlayer("select");slot.replaceChildren();expand(true)
}
function skip(d){
 const m=currentMode;
 const n=order[m].length;selectSong(((pos[m]??0)+d+n)%n)
}
el('prev').onclick=()=>skip(-1);el('next').onclick=()=>skip(1);
function expand(v){
 if(currentMode==='exam')return;
 opened=v;el('advance').hidden=!v;navUI();deck.setAttribute('aria-expanded',v);
 slot.hidden=!v;
 if(v&&!slot.firstChild){
 const f=document.createElement('iframe');
 f.title=el('album').textContent+' · 网易云音乐';
 f.style='width:100%;height:110px;border:0;border-radius:10px;display:block';
 f.allow='autoplay';
 const i=pos[currentMode];
 logPlayer('frame-request');
 f.addEventListener('error',()=>logPlayer('frame-error'));
 f.src='https://music.163.com/outchain/player?type=2&id='+order[currentMode][i]+'&auto=1&height=90'
 f.addEventListener('load',()=>{
   if(slot.firstChild!==f||finishIfDue())return;
   logPlayer('frame-load');f.dataset.ready='1';
   scheduleTrack(f);
 },{once:true});
 slot.append(f)
 }
}
deck.onclick=()=>expand(!opened);
function musicUI(){clearTimeout(advanceTimer);
 const rest=currentMode==='short';
 document.body.classList.toggle('rest',rest);
 const exam=currentMode==='exam';
 document.body.classList.toggle('exam',exam);
 document.querySelector('.music').hidden=exam;
 if(exam){opened=false;setAdvance(false);slot.replaceChildren();deck.setAttribute('aria-expanded','false');return}
 cover(rest);
 el('tag').textContent=rest?'短休歌单':'专注歌单';
 el('album').textContent=rest?'Future Garage｜Amibient':'^^';
 slot.replaceChildren();expand(opened);
}
function updateUI() {
        const formatted = formatTime(remainingSeconds);
        renderPixelClock(formatted);pixelClockSvg.setAttribute('aria-label',formatted);

        const ratio = totalSeconds > 0 ? (remainingSeconds / totalSeconds) * 100 : 0;
        progressFill.style.width = Math.max(0, Math.min(100, ratio)) + '%';
        progressFill.style.backgroundColor = isAlerting ? '#F5A3A6' : MODES[currentMode].color;

        if (isAlerting) {
          btnToggle.textContent = '重新开始';
        } else {
          if (isRunning) {
            btnToggle.textContent = '暂停';
          } else if (remainingSeconds < totalSeconds && remainingSeconds > 0) {
            btnToggle.textContent = '继续';
          } else {
            btnToggle.textContent = '开始';
          }
        }
      }

      // ================= 计时器核心逻辑 =================
      function stopTimer() {
        clearTimeout(endTimer);sessionEnd=0;
        if (timerId) {
          clearInterval(timerId);
          timerId = null;
        }
        isRunning = false;
      }

      function startTimer() {
        if(soundEnabled && currentMode==='exam'){
          try{
            audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();
            if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
          }catch{}
        }
        if (isRunning) return;
        if (isAlerting || remainingSeconds <= 0) {
          resetTimer();
        }
        isRunning = true;
        isAlerting = false;
        updateUI();

        sessionEnd=Date.now()+remainingSeconds*1000;
        endTimer=setTimeout(finishIfDue,remainingSeconds*1000);
        timerId=setInterval(tick,1000);
      }

      function pauseTimer() {
        if(finishIfDue())return;tick();
        stopTimer();
        updateUI();
      }

      function resetTimer() {
        stopTimer();
        isAlerting = false;
        totalSeconds = MODES[currentMode].minutes * 60;
        remainingSeconds = totalSeconds;
        updateUI();
      }

      function switchMode(modeKey) {
        if(currentMode===modeKey)return;currentMode = modeKey;logPlayer('mode');musicUI();
        modePills.forEach((pill) => {
          const active = pill.dataset.mode === modeKey;
          pill.classList.toggle('active', active);
          pill.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        resetTimer();
      }

      // ================= 图片加载、本地存储与拖拽支持 =================
      // ================= 控制按钮事件 =================
      modePills.forEach((pill) => {
        pill.addEventListener('click', () => switchMode(pill.dataset.mode));
      });

      btnToggle.addEventListener('click', () => {
        if (isAlerting) {
          resetTimer();
          return;
        }
        if (isRunning) {
          pauseTimer();
        } else {
          startTimer();
        }
      });

      btnReset.addEventListener('click', resetTimer);


btnSound.onclick=()=>{
 soundEnabled=!soundEnabled;
 iconSoundOn.classList.toggle("hidden-icon",!soundEnabled);
 iconSoundOff.classList.toggle("hidden-icon",soundEnabled);
 btnSound.setAttribute("aria-pressed",String(soundEnabled));
 btnSound.title=soundEnabled?"提示音已开启":"提示音已静音";
 if(soundEnabled)playGentleChime();
};



const film=document.createElement('canvas');
film.width=1680;film.height=1260;
film.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated';
artImage.after(film);
const ctx=film.getContext('2d');
ctx.imageSmoothingEnabled=false;
ctx.scale(9,9);
function paint(x,y,w,h,c='#fff'){
 ctx.fillStyle=c;ctx.fillRect(x,y,w,h);
}

const sprite=document.createElement('canvas'),sky=document.createElement('canvas');
for(const c of [sprite,sky]){c.width=1680;c.height=1260}
const g=sprite.getContext('2d'),h=sky.getContext('2d');
function setup(){
 g.drawImage(artImage,0,0);
 const im=g.getImageData(0,0,1680,1260),p=new Uint32Array(im.data.buffer),q=new Int32Array(p.length);
 let a=0,n=0;
 function visit(i){if(p[i]===4294967295){p[i]=0;q[n++]=i}}
 visit(0);
 // Clear the enclosed background between the legs, preserving both white stripes.
 visit((111*9+4)*1680+122*9+4);
 while(a<n){let i=q[a++];visit(i-1);visit(i+1);visit(i-1680);visit(i+1680)}
 g.putImageData(im,0,0);g.clearRect(0,400,810,265);
 g.clearRect(169*9,60*9,9,9);
 h.scale(9,9);h.fillStyle='#191f43';h.fillRect(0,0,187,140);
 let seed=127;function rand(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=0;i<96;i++){
 let x=Math.floor(rand()*185),y=Math.floor(rand()*112);
 if(x<94&&y>40||x>70&&x<104&&y<54)continue;
 h.fillStyle=['#505b91','#7988bf','#bec6ec'][i%3];h.fillRect(x,y,1,1)
 }
 h.fillStyle='#ffe6a4';
 for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++)if(x*x+y*y<=100&&(x-5)**2+(y+3)**2>81)h.fillRect(29+x,21+y,1,1);
 for(let [x,y] of [[12,34],[49,18],[65,34],[157,23],[173,43],[111,14],[17,95]]){
 h.fillRect(x-2,y,5,1);h.fillRect(x,y-2,1,5)
 }
 h.fillStyle='#121832';h.fillRect(0,126,187,14);
 h.fillStyle='#373150';h.fillRect(72,126,81,1);
}
let last='',lastSetup=false;
function frame(){
 const t=performance.now(), b=(t+1450)%3700;
 const active=artImage.complete && artImage.naturalWidth===1680 && artImage.src===original;
 const sleep=currentMode==="short";const blink=sleep?2:active && b>3420 ? (b>3480 && b<3640?2:1):0;
 const exam=currentMode==="exam",rush=exam&&isRunning;
 const pen=active && isRunning && !sleep ? [0,1,1,0,1,0,0,1,0,0,0,0][Math.floor(t/(rush?85:155))%12]:0;
 const wag=exam?(rush?[0,1,2,3,4,3,2,1][Math.floor(t/90)%8]:0):active&&!sleep?[0,0,1,2,3,3,2,1,0,0,0,0,0,1,2,2,1,0][Math.floor(t/150)%18]:0;
 if(!active)return;const key=[rush?Math.floor(t/70):-1,sleep?Math.floor(t/120):-1,blink,pen,wag].join('-');
 if(last===key)return;
 last=key;

 if(!lastSetup){setup();lastSetup=true}
 ctx.drawImage(sky,0,0,1680/9,140);
 ctx.drawImage(sprite,0,0,1680/9,140);

 if(rush){
   // Two staggered sweat drops above the brow.
   for(let i=0;i<2;i++){
     const f=((t+540*i)%1420)/1420;
     if(f>.82)continue;
     const x=104-7*i-Math.round(f*7),y=49+7*i-Math.round(30*f-32*f*f);
     const c='#67cdfc';
     if(f<.1||f>.7){paint(x,y,2,2,c);continue}
     paint(x+1,y,1,2,c);paint(x,y+2,3,2,c);
     paint(x-1,y+4,5,2,c);paint(x,y+6,3,1,'#4085dd');
     paint(x,y+3,1,2,'#e7fbff');
   }
   // Sparks jump outward from the point of contact with the paper.
   const gold='#ffd454',hot='#fff6af',red='#ff7846';
   paint(114,97,3,1,hot);paint(115,96,1,3,gold);
   for(const [dx,dy,offset] of [[-14,-7,0],[-9,-14,170],[9,-10,320],[15,-5,80],[-17,-3,410]]){
     const f=((t+offset)%700)/700;
     if(f>.8)continue;
     const x=115+Math.round(dx*f),y=97+Math.round(dy*f+4*f*f);
     const color=f<.3?hot:f<.56?gold:red;
     paint(x,y,1,1,color);
     if(f<.53)paint(x-Math.sign(dx),y+1,1,1,gold);
     if(f>.33&&f<.5){paint(x-1,y,3,1,gold);paint(x,y-1,1,3,gold);paint(x,y,1,1,hot)}
   }
 }
 if(sleep){
 for(let i=0;i<3;i++){
 const f=((t/3600+i/3)%1),x=99-Math.round(24*f+2*Math.sin(f*6)),y=49-Math.round(f*37),w=4+Math.floor(f*5);
 ctx.globalAlpha=Math.min(1,6*f,6*(1-f));
 paint(x,y,w,1,'#ffedb7');paint(x,y+w-1,w,1,'#ffedb7');
 for(let k=1;k<w-1;k++)paint(x+w-1-k,y+k,1,1,'#ffedb7');
 ctx.globalAlpha=1
 }
 }
 if(wag){
 for(let y=55;y<=76;y++){
 const x=y<60?160:154;
 const dx=Math.round(wag*Math.min(1,(77-y)/12));
 ctx.drawImage(sky,x*9,y*9,(176-x)*9,9,x,y,176-x,1);
 ctx.drawImage(sprite,x*9,y*9,(176-x)*9,9,x+dx,y,176-x,1);
 }
 }
 if(blink){
 const ink='#142030';
 const rows=[[114,1,130,2],[114,2,128,3],[114,3,126,4],[114,4,125,5],[114,4,125,5],[114,4,125,5],[114,4,125,5],[114,4,125,5],[114,4,126,4],[114,3,126,5]];
 rows.slice(0,blink===2?10:6).forEach(([x,w,u,v],i)=>{paint(x,69+i,w,1);paint(u,69+i,v,1)});
 const y=blink===2?76:74;
 paint(114,y,4,1,ink);paint(125,y,5,1,ink);
 paint(113,y-1,1,1,ink);paint(130,y-1,1,1,ink);
 }
 if(pen){
 [3,4,4,5,6,5,6,5,4].forEach((width,i)=>{
 const x=106+(i>=8?4:i===7?3:i>=5?2:0),y=84+i;
 ctx.drawImage(sky,x*9,y*9,width*9,9,x,y,width,1);
 ctx.drawImage(sprite,x*9,y*9,width*9,9,x-1,y,width,1);
 });
 }
}

musicUI();frame();
let lastDraw=0,visible=true;
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting;
}).observe(film);
function drawVisible(time){
 if(visible&&!document.hidden&&time-lastDraw>=48){frame();lastDraw=time}
 requestAnimationFrame(drawVisible);
}
requestAnimationFrame(drawVisible);

      updateUI();
    })();


document.addEventListener('keydown',e=>{if(e.key==='Escape')parent.postMessage('museum-clock-hide',location.origin)});
document.querySelector('#deck').addEventListener('click',e=>requestAnimationFrame(()=>{if(e.target.closest('#deck').getAttribute('aria-expanded')==='true')document.querySelector('.music').scrollIntoView({block:'nearest'});else scrollTo(0,0)}));
