export const GAME_CONFIG = {
    width: 30,
    height: 20,
    tileSize: 24,

    canvasWidth: 720,
    canvasHeight: 480,

    pixelArt: true
};

// colisao do boneco
export const TILE_TYPES = {
    floor:    { name: 'Piso',     symbol: '',  color: 0x8b7355, cost: 50,  materials: 1, days: 1, layer: 1 },
    wall:     { name: 'Parede',   symbol: '▦', color: 0x9baabe, cost: 150, materials: 3, days: 2, layer: 2, solid: true },
    door:     { name: 'Porta',    symbol: 'D', color: 0x8b4513, cost: 200, materials: 2, days: 1, layer: 3 },
    window:   { name: 'Janela',   symbol: '═', color: 0x79baf1, cost: 180, materials: 2, days: 1, layer: 3, solid: true },
    bedroom:  { name: 'Quarto',   symbol: 'Q', color: 0x7189bd, cost: 100, materials: 1, days: 1, layer: 1 },
    bathroom: { name: 'Banheiro', symbol: 'B', color: 0x65b8b0, cost: 120, materials: 1, days: 1, layer: 1 },
    living:   { name: 'Sala',     symbol: 'S', color: 0xc69b63, cost: 100, materials: 1, days: 1, layer: 1 },
    kitchen:  { name: 'Cozinha',  symbol: 'C', color: 0xc77b52, cost: 130, materials: 1, days: 1, layer: 1 },
    garage:   { name: 'Garagem',  symbol: 'G', color: 0x777f8c, cost: 140, materials: 2, days: 1, layer: 1 },
    garden:   { name: 'Jardim',   symbol: '♣', color: 0x5b9b62, cost: 40,  materials: 1, days: 1, layer: 0 }
};

export const ROOM_TYPES = ['bedroom', 'bathroom', 'living', 'kitchen', 'garage'];

// Tamanho dos cômodos (em quadrados, sem contar paredes)
// min = menor tamanho aceito pelo cliente; ref = tamanho usado para calcular orçamento/prazo
export const ROOM_RULES = {
    bedroom:  { min: 6, ref: 9 },
    bathroom: { min: 4, ref: 4 },
    living:   { min: 9, ref: 12 },
    kitchen:  { min: 6, ref: 9 },
    garage:   { min: 8, ref: 12 }
};

export const BALANCE = {
    requireWalls: true,   // cômodo só vale se estiver fechado e tiver porta
    moneyMargin: 1.2,     // folga sobre o custo da casa de referência (1.2 = 20%)
    materialMargin: 1.2,  // folga de materiais no depósito
    deadlineMargin: 1.2,  // folga no prazo
    tripEffort: 5,        // tempo gasto a cada ida ao depósito (10 = 1 dia)
    helperFee: 0.25       // acréscimo no custo do que o ajudante constrói
};

export const REQUIREMENTS = {
    bedroom: 'Quartos',
    bathroom: 'Banheiros',
    living: 'Salas',
    kitchen: 'Cozinhas',
    garage: 'Garagens',
    window: 'Janelas'
};

export const BUILDER_CONFIG = {  //confs do boneco:
    bagCapacity: 20,             // qtd de materiais que o personagem carrega
    effortPerDay: 10,            // pontos de trabalho que formam 1 dia (ver "days" em TILE_TYPES)
    stepMs: 130,                 // tempo entre passos
    workMs: 300                  // tempo de animação por do quadrado construído
};