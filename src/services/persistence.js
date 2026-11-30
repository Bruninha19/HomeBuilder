// Arquivos JSON e salvamento automático no navegador
const STORAGE_KEY = 'houseBuilder_v2';

export function downloadJSON(data, filename) {
    const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: 'application/json;charset=utf-8' }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readJSONFile(file) {
    return JSON.parse(await file.text());
}

export function saveLocal(data) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
        console.warn('Erro ao salvar:', error);
    }
}

export function loadLocal() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (error) {
        console.warn('Erro ao ler o salvamento:', error);
        return null;
    }
}