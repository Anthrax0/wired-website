(() => {
  "use strict";
  const selector = ".yokai-owned-art, .pet-adopt-art.yokai-motion, .profile-yokai-card .profile-yokai-art";
  // Visual affinities only: they do not alter skills, stats or elemental combat.
  const families = {
    spirit: "nekomata bakeneko kitsune kasaobake zashikiwarashi moonfox cloudkit",
    fire: "oni akamanto makuwaurinobakemono auroraphenix glimmerdragon",
    earth: "nurikabe sasquatch bigfoot kodama mossling yanari komainu",
    lightning: "tengu yatagarasu kamaitachi",
    shadow: "onryo shinigami gashadokuro jinmenken nuppeppo nurarihyon betobetosan dodomeki kejoro keukegen jorogumo jurogumo rokurokubi futakuchionna ushioni shironeri tsutsugamushi",
    ice: "yeti yukionna mythicalyeti snowyeti yokaiyeti",
    water: "kappa emberpup nureonna amabie starwhale"
  };
  const affinities = new Map();
  for (const [effect, keys] of Object.entries(families)) for (const key of keys.split(" ")) affinities.set(key, effect);
  const normalize = value => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
  function decorate(art) {
    const profile = art.closest(".profile-yokai-card");
    const owned = art.closest("[data-owned-yokai]");
    const source = profile || art;
    const species = [...source.classList].filter(c => c.startsWith("yokai-")).map(c => normalize(c.slice(6))).find(c => affinities.has(c));
    const levelText = owned?.querySelector(".pet-level")?.textContent || profile?.querySelector(".profile-yokai-info p")?.textContent || "";
    const level = Number(levelText.match(/(?:LVL|Level)\s+(\d+)/i)?.[1] || 1);
    art.dataset.wiredAura = affinities.get(species) || "spirit";
    art.dataset.wiredAuraStage = String(level >= 90 ? 4 : level >= 45 ? 3 : level >= 15 ? 2 : 1);
  }
  let scheduled = false;
  const scan = () => { scheduled = false; document.querySelectorAll(selector).forEach(decorate); };
  function schedule() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(scan); }
  }
  function start() {
    scan();
    new MutationObserver(records => {
      if (records.some(r => {
        const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        return target?.closest(".pet-level, .profile-yokai-info") ||
          [...r.addedNodes].some(n => n.nodeType === 1 && (n.matches(selector) || n.querySelector(selector)));
      })) schedule();
    }).observe(document.body, {childList:true, characterData:true, subtree:true});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",start,{once:true}); else start();
})();
