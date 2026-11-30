// Cliente aleatório: o pedido é sorteado e os limites são calculados a partir dele
import { briefLimits } from './balanceRules.js';

const NAMES = [
    'Residência Moderna', 'Casa da Família', 'Refúgio de Férias', 'Casa dos Sonhos',
    'Lar Contemporâneo', 'Vila Familiar', 'Sobrado Aurora', 'Casa Horizonte'
];

const STYLES = ['modern', 'classic', 'rustic', 'industrial', 'minimalist'];

const NOTES = [
    'A casa deve ter ambientes claros e bem ventilados.',
    'Priorizar um espaço externo agradável para a família.',
    'Gostamos de ambientes confortáveis e com boa iluminação.',
    'Queremos uma casa prática, moderna e econômica.',
    'A residência deve ter espaço para receber visitas.',
    'Preferimos ambientes bem distribuídos.',
    'Sem observações adicionais.'
];

export function generateClient(random = Math.random) {
    const integer = (min, max) => Math.floor(random() * (max - min + 1)) + min;
    const pick = list => list[integer(0, list.length - 1)];

    const requirements = {
        bedroom: integer(1, 3),
        bathroom: integer(1, 2),
        living: 1,
        kitchen: 1,
        garage: integer(0, 1),
        window: integer(3, 8)
    };

    return {
        name: pick(NAMES),
        style: pick(STYLES),
        notes: pick(NOTES),
        requirements,
        ...briefLimits(requirements)
    };
}
