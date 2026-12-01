// Arquivos JSON e salvamento automático no navegador
const STORAGE_KEY = 'houseBuilder_v2';
const LEGACY_PROJECT_KEY = 'houseBuilder_project';
const LEGACY_CONSTRUCTION_KEY = 'houseBuilder_construction';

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
        const current = localStorage.getItem(STORAGE_KEY);

        if (current) return JSON.parse(current);

        const legacyProject = localStorage.getItem(LEGACY_PROJECT_KEY);
        if (!legacyProject) return null;

        const project = JSON.parse(legacyProject);
        if (!project || typeof project !== 'object') {
            throw new Error('O projeto legado salvo não é válido.');
        }

        const legacyConstruction = localStorage.getItem(LEGACY_CONSTRUCTION_KEY);
        const migrated = {
            project,
            draft: project.floorPlan?.grid ?? null,
            construction: legacyConstruction
                ? JSON.parse(legacyConstruction)
                : project.construction ?? null
        };

        saveLocal(migrated);
        return migrated;
    } catch (error) {
        console.warn('Erro ao ler o salvamento:', error);
        return null;
    }
}