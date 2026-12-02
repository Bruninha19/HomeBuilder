export const GAME_CONFIG = {
    width: 30,
    height: 20,
    tileSize: 24,
    maxArea: 600,
    maxFloors: 2,

    canvasWidth: 720,
    canvasHeight: 480,

    pixelArt: true
};

// colisao do boneco
export const TILE_TYPES = {
    floor:    { name: 'Piso',     symbol: '',  color: 0x8b7355, cost: 50,  materials: 1, days: 1, layer: 1, sprite: '/assets/sprites/floor.png' },

    wall:     { name: 'Parede',   symbol: '▦', color: 0x9baabe, cost: 150, materials: 3, days: 2, layer: 2, solid: true, sprite: '/assets/sprites/parede.png' },
    door:     { name: 'Porta',    symbol: 'D', color: 0x8b4513, cost: 200, materials: 2, days: 1, layer: 3, sprite: '/assets/sprites/porta_2.png' },
    window:   { name: 'Janela',   symbol: '═', color: 0x79baf1, cost: 180, materials: 2, days: 1, layer: 3, solid: true, sprite: '/assets/sprites/janela.png' },
    bedroom:  { name: 'Quarto',   symbol: 'Q', color: 0x7189bd, cost: 100, materials: 1, days: 1, layer: 1, sprite: '/assets/sprites/piso_quarto.png' },
    bathroom: { name: 'Banheiro', symbol: 'B', color: 0x65b8b0, cost: 120, materials: 1, days: 1, layer: 1, sprite: '/assets/sprites/piso_banheiro.png' },
    living:   { name: 'Sala',     symbol: 'S', color: 0xc69b63, cost: 100, materials: 1, days: 1, layer: 1, sprite: '/assets/sprites/piso_sala.png' },
    kitchen:  { name: 'Cozinha',  symbol: 'C', color: 0xc77b52, cost: 130, materials: 1, days: 1, layer: 1, sprite: '/assets/sprites/piso_cozinha.png' },
    garage:   { name: 'Garagem',  symbol: 'G', color: 0x777f8c, cost: 140, materials: 2, days: 1, layer: 1, sprite: '/assets/sprites/piso_garagem.png' },
    garden:   { name: 'Jardim',   symbol: '♣', color: 0x5b9b62, cost: 40,  materials: 1, days: 1, layer: 0, sprite: '/assets/sprites/jardim.png' }
};

export const ROOM_TYPES = ['bedroom', 'bathroom', 'living', 'kitchen', 'garage'];

export const REQUIREMENTS = {
    bedroom: 'Quartos',
    bathroom: 'Banheiros',
    living: 'Salas',
    kitchen: 'Cozinhas',
    garage: 'Garagens',
    window: 'Janelas',
    area: 'Área desejada (m²)'
};

export const BUILDER_CONFIG = {  //confs do boneco:
    bagCapacity: 20,             // qtd de materiais que o personagem carrega
    budgetPerMaterial: 100,      // estoque do depósito = orçamento / este valor
    effortPerDay: 10,            // dias de trabalho para construir um quadrado
    stepMs: 130,                 // tempo entre passos
    workMs: 300,                 // tempo de animação por do quadrado construído
    maxHelpers: 3,
    helperCostRate: 0.025
};