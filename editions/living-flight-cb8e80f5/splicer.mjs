const id = value => document.getElementById(value);
const openButton = id('splicer-open');
const panel = id('splicer-controls');
const findButton = id('splicer-find');
const status = id('splicer-status');
const projector = id('splicer-screen');
const film = id('splicer-film');
const watchButton = id('splicer-watch');
const transportButton = panel.querySelector('[data-astronaut-cue="transport"]');
const markers = Array.from(projector.querySelectorAll('[data-splicer-second]'));
const dispatch = (name, detail = {}) => window.dispatchEvent(new CustomEvent('monumental:' + name, {detail}));
let actor = {ready:false,visible:false,gesture:'neutral',transport:true,mechanisms:{}};
let lastManual = -Infinity;
let chapter = 0;
let moodTimer;
let pendingSeek = null;
let lastScene = -1;
let savedScroll = 0;
let wasPlayingBeforeHidden = false;
const route = new URL(location.href);
const previewCue = route.searchParams.get('gesture');

// A shared preview can take the visitor through the public scroll-driven shot.
// The ordinary entrance and the existing inspection link retain their own routes.
if (route.searchParams.get('shot') === 'pass') {
  window.addEventListener('phase2:entered', () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const inputs = new AbortController();
    let frame, previousTime, elapsed = 0;
    const scrollTrack = id('scroll');
    const startMark = 47.65, endMark = 48.68, duration = 9;
    function stop() {
      cancelAnimationFrame(frame);
      inputs.abort();
    }
    function follow(time) {
      if (document.hidden || !window.__three?.hero.figure.state.ready) {
        previousTime = undefined;
      } else {
        if (previousTime !== undefined) elapsed += Math.min((time - previousTime) / 1000,.12);
        previousTime = time;
        const fraction = Math.min(elapsed / duration,1);
        const ease = fraction*fraction*(3-2*fraction);
        const mark = startMark+(endMark-startMark)*ease;
        window.scrollTo({top:mark/(window.__story.count-1)*(scrollTrack.offsetHeight-innerHeight),behavior:'instant'});
        if (fraction >= 1) return stop();
      }
      frame = requestAnimationFrame(follow);
    }
    for (const event of ['wheel','touchstart','pointerdown','keydown','pagehide']) {
      window.addEventListener(event,stop,{capture:true,passive:true,signal:inputs.signal});
    }
    document.addEventListener('visibilitychange',()=>{previousTime=undefined;},{signal:inputs.signal});
    window.addEventListener('phase2:error',stop,{signal:inputs.signal});
    if (scrollTrack) frame = requestAnimationFrame(follow);
  },{once:true});
}

function setPanel(open, focus = false) {
  if (projector.open) return;
  panel.hidden = !open;
  openButton.setAttribute('aria-expanded', String(open));
  if (focus) (open ? id('splicer-hide') : openButton).focus({preventScroll:true});
}
function updateActor(event) {
  const previous = actor;
  actor = event.detail;
  transportButton.setAttribute('aria-pressed',String(actor.transport));
  transportButton.textContent = actor.transport ? 'Reel turning' : 'Reel paused';
  panel.querySelectorAll('[data-astronaut-cue]').forEach(button => {
    const cue = button.dataset.astronautCue;
    if (cue === 'transport') return;
    const mechanism = Object.hasOwn(actor.mechanisms,cue);
    const active = mechanism ? actor.mechanisms[cue] : cue === actor.gesture;
    if (mechanism) button.setAttribute('aria-pressed', String(active));
    button.toggleAttribute('data-playing',active);
    button.disabled = !!actor.failed;
  });
  findButton.disabled = transportButton.disabled = !!actor.failed;
  if (actor.failed) status.textContent = 'The character could not load. His film is available to watch.';
  if (actor.visible && !previous.visible) scheduleMood();
}
function scheduleMood() {
  clearTimeout(moodTimer);
  if (!actor.visible || performance.now() - lastManual < 8500 || projector.open) return;
  const cue = ({4:'wonder',5:'wave',6:'heart'})[chapter];
  if (!cue) return;
  moodTimer = setTimeout(() => {
    if (actor.visible && actor.gesture !== cue && performance.now() - lastManual >= 8500 && !projector.open)
      dispatch('astronaut-cue', {id:cue});
  }, 650);
}
window.addEventListener('monumental:astronaut-state',updateActor);
window.addEventListener('phase2:chapter', event => {chapter=event.detail.index;scheduleMood();});
window.addEventListener('phase2:ready', () => dispatch('astronaut-status'));
if (route.searchParams.get('shot') === 'flight') {
  if (['wave','wonder','heart','brace'].includes(previewCue)) {
    window.addEventListener('monumental:astronaut-arrived', () => {
      if (lastManual !== -Infinity || projector.open) return;
      clearTimeout(moodTimer);
      lastManual = performance.now();
      dispatch('astronaut-cue', {id:previewCue});
    },{once:true});
  }
  window.addEventListener('phase2:entered', () => {
    requestAnimationFrame(() => dispatch('astronaut-find'));
  },{once:true});
}
dispatch('astronaut-status');
openButton.addEventListener('click', event => {
  if (document.body.classList.contains('phase-index-expanded')) id('index-btn').click();
  setPanel(panel.hidden,event.detail === 0);
});
id('splicer-hide').addEventListener('click', () => setPanel(false,true));
document.addEventListener('pointerdown', event => {
  if (!panel.hidden && !projector.open && !panel.contains(event.target) && !openButton.contains(event.target))
    setPanel(false);
});
window.addEventListener('phase2:gallery', event => {if (event.detail.open) setPanel(false);});
findButton.addEventListener('click', () => {
  dispatch('astronaut-find');
  status.textContent = 'Moving to the astronaut’s flight.';
});
panel.addEventListener('click', event => {
  const button = event.target.closest('[data-astronaut-cue]');
  if (!button) return;
  const cue = button.dataset.astronautCue;
  clearTimeout(moodTimer);
  lastManual = performance.now();
  if (!actor.visible) dispatch('astronaut-find');
  dispatch('astronaut-cue', {id:cue === actor.gesture && cue !== 'wave' ? 'neutral' : cue});
});
panel.addEventListener('wheel', event => event.stopPropagation(), {passive:true});
panel.addEventListener('touchmove', event => event.stopPropagation(), {passive:true});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden && !projector.open) {
    event.preventDefault();
    setPanel(false,true);
  }
});

function setMarker() {
  let scene = -1;
  markers.forEach((mark,index) => {if (film.currentTime >= Number(mark.dataset.splicerSecond)) scene=index;});
  if (film.currentTime >= 25.75) scene=-1;
  if (lastScene === scene) return;
  lastScene=scene;
  markers.forEach((mark,index) => {
    if (index === scene) mark.setAttribute('aria-current','true');
    else mark.removeAttribute('aria-current');
  });
}
function seek(time) {
  if (film.readyState < 1) {pendingSeek=time;return;}
  film.currentTime = time;
  pendingSeek = null;
  setMarker();
}
function openFilm() {
  if (projector.open) return;
  savedScroll=scrollY;
  film.poster = film.dataset.poster;
  if (!film.hasAttribute('src')) film.src = film.dataset.media;
  film.muted = id('sound-btn').getAttribute('aria-pressed') !== 'true';
  projector.showModal();
  document.documentElement.classList.add('splicer-screening');
  dispatch('screening',{open:true});
  seek(0);
  id('splicer-return').focus({preventScroll:true});
  film.play().catch(()=>{ /* Native playback controls remain available. */ });
}
watchButton.addEventListener('click',openFilm);
film.addEventListener('loadedmetadata', () => {if (pendingSeek!==null) seek(pendingSeek);});
film.addEventListener('timeupdate',setMarker);
markers.forEach(marker => marker.addEventListener('click', () => seek(Number(marker.dataset.splicerSecond))));
id('splicer-return').addEventListener('click', () => projector.close());
projector.addEventListener('click', event => {if (event.target === projector) projector.close();});
projector.addEventListener('keydown', event => event.stopPropagation());
projector.addEventListener('close', () => {
  film.pause();
  wasPlayingBeforeHidden=false;
  document.documentElement.classList.remove('splicer-screening');
  if (Math.abs(scrollY-savedScroll)>1) window.scrollTo({top:savedScroll,behavior:'instant'});
  dispatch('screening',{open:false});
  watchButton.focus({preventScroll:true});
});
document.addEventListener('visibilitychange', () => {
  if (!projector.open) return;
  if (document.hidden) {wasPlayingBeforeHidden = !film.paused;film.pause();}
  else if (wasPlayingBeforeHidden) {wasPlayingBeforeHidden=false;film.play().catch(()=>{});}
});
window.addEventListener('pagehide', () => {if (projector.open) projector.close();});

