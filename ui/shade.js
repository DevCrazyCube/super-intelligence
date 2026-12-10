// The invisible window behind SI's popup: a click anywhere on it puts SI back.
addEventListener('pointerdown', () => window.spot.close());
addEventListener('contextmenu', e => e.preventDefault());
