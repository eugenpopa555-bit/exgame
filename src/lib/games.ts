export const GAME_CATALOG = [
  {
    id: 'lucky-wheel',
    to: '/gaming/roata-norocului',
    titleRo: 'ROATA NOROCULUI',
    titleRu: 'КОЛЕСО УДАЧИ',
    detailRo: 'Premii reale · 1 rotire gratuită / 24 ore',
    detailRu: 'Реальные призы · 1 бесплатный спин / 24 часа',
  },
  {
    id: 'diamond-racing',
    to: '/gaming/diamond-racing',
    titleRo: 'EX DIAMOND RACING',
    titleRu: 'EX DIAMOND RACING',
    detailRo: '100–160 💎 · Livrare manuală de către EX GAMING',
    detailRu: '100–160 💎 · Ручная доставка от EX GAMING',
  },
  {
    id: 'ex-runner',
    to: '/gaming/ex-runner',
    titleRo: 'EX RUNNER',
    titleRu: 'EX RUNNER',
    detailRo: '10.000 de puncte → 110 💎 · 1 încercare pe zi',
    detailRu: '10 000 очков → 110 💎 · 1 попытка в день',
  },
  {
    id: 'ex-jump',
    to: '/gaming/ex-jump',
    titleRo: 'EX FLAME JUMP',
    titleRu: 'EX FLAME JUMP',
    detailRo: '20.000 de puncte → 310 💎 · 1 încercare pe zi',
    detailRu: '20 000 очков → 310 💎 · 1 попытка в день',
  },
  {
    id: 'ex-dash',
    to: '/gaming/ex-dash',
    titleRo: 'EX PENGUIN DASH',
    titleRu: 'EX PENGUIN DASH',
    detailRo: '15.000 de puncte → 210 💎 · 1 încercare pe zi',
    detailRu: '15 000 очков → 210 💎 · 1 попытка в день',
  },
  {
    id: 'ex-swing',
    to: '/gaming/ex-swing',
    titleRo: 'EX DRAGON SWING',
    titleRu: 'EX DRAGON SWING',
    detailRo: '15.000 de puncte → 210 💎 · 1 încercare pe zi',
    detailRu: '15 000 очков → 210 💎 · 1 попытка в день',
  },
  {
    id: 'ex-puzzle',
    to: '/gaming/ex-puzzle',
    titleRo: 'EX PUZZLE',
    titleRu: 'EX PUZZLE',
    detailRo: '10 poze în 15 minute → 110 💎 · 1 încercare pe zi',
    detailRu: '10 картинок за 15 минут → 110 💎 · 1 попытка в день',
  },
  {
    id: 'piano-tiles',
    to: '/gaming/piano-tiles',
    titleRo: 'EX PIANO TILES',
    titleRu: 'EX PIANO TILES',
    detailRo: '3 coroane · Viteză maximă → Voucher săptămânal',
    detailRu: '3 короны · Макс. скорость → Недельный ваучер',
  },
  {
    id: 'last-zone',
    to: '/gaming/last-zone',
    titleRo: 'EX LAST ZONE',
    titleRu: 'EX LAST ZONE',
    detailRo: 'Battle Royale 3D · Lobby 3D · Pe tot ecranul',
    detailRu: '3D Королевская битва · 3D-лобби · На весь экран',
  },
  { id:'combat-3d',to:'/gaming/combat-3d',titleRo:'EX COMBAT 3D',titleRu:'EX COMBAT 3D',detailRo:'Training 1 VS 1 · Soldați 3D · Fără premii',detailRu:'Тренировка 1 VS 1 · 3D-бойцы · Без призов' },
  { id: 'russian-draughts', to: '/gaming/dame', titleRo: 'EX DAME RUSEȘTI', titleRu: 'EX РУССКИЕ ШАШКИ', detailRo: '1 VS 1 · Gratis · Lobby, chat și spectatori', detailRu: '1 VS 1 · Бесплатно · Лобби, чат и зрители' },
  { id: 'retakes-io', to: '/gaming/retakes-io', titleRo: 'RETAKES.IO', titleRu: 'RETAKES.IO', detailRo: 'FPS multiplayer · Se deschide pe pagina oficială Y8', detailRu: 'Онлайн-шутер · Открывается на официальной странице Y8' },
] as const;

/** Y8 offers only a link (no iframe code) for Retakes.io, so the game opens on its official page. */
export const RETAKES_OFFICIAL_URL = 'https://ro.y8.com/games/retakes_io';
/** Thumbnail published by Y8 for linking to the game; hotlinked, never copied. */
export const RETAKES_COVER_URL = 'https://cdn2.y8.com/cloudimage/415199/file/w380h285_retina_webp-9693321159c8f10346cfee8d63c5cd9b.webp';

