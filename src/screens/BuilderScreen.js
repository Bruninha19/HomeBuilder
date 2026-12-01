import { Graphics, Text, Container } from 'pixi.js';
import { GAME_CONFIG, BUILDER_CONFIG } from '../config/gameConfig.js';
import { state, subscribe, persist, loadProject } from '../core/gameState.js';
import * as rules from '../core/constructionRules.js';
import { exportProject } from '../services/projectService.js';
import { PlanRenderer } from '../rendering/PlanRenderer.js';
import { WorkerSprite } from '../rendering/WorkerSprite.js';
import { cellFromEvent } from '../rendering/createPixiApp.js';
import { byId, escapeHTML, notify } from '../ui/helpers.js';
import { readJSONFile } from '../services/persistence.js';

const { tileSize } = GAME_CONFIG;

const DIRECTIONS = {
    ArrowUp: [0, -1], KeyW: [0, -1],
    ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0],
    ArrowRight: [1, 0], KeyD: [1, 0]
};

export class BuilderScreen {
    constructor(app) {
        this.plan = new PlanRenderer();
        this.depotLayer = this.createDepot();
        this.cursor = new Graphics();
        this.worker = new WorkerSprite();

        app.stage.addChild(
            this.plan.container,
            this.depotLayer,
            this.cursor,
            this.worker.container
        );

        this.held = [];    // teclas de direção pressionadas
        this.path = [];    // caminho a percorrer
        this.cooldown = 0; // tempo até o próximo passo
        this.work = null;  // construção em andamento
        this.arrival = null;
        this.auto = false;
        this.hasImportedProject = false;
        this.importedProjectId = sessionStorage.getItem('houseBuilder_builderProject');

        this.bindKeyboard();
        this.bindControls(app);

        app.ticker.add(ticker => this.update(ticker.deltaMS));

        subscribe(() => this.reset());
        this.reset();
    }

    createDepot() {
        const depot = new Container();
        const box = new Graphics()
            .rect(2, 2, tileSize - 4, tileSize - 4)
            .fill(0xb5651d)
            .stroke({ color: 0xffd23f, width: 2 });

        const label = new Text({
            text: 'M',
            style: { fontFamily: 'monospace', fontSize: 13, fontWeight: 'bold', fill: 0xffffff }
        });

        label.anchor.set(0.5);
        label.position.set(tileSize / 2);
        depot.addChild(box, label);

        return depot;
    }

    get ready() {
        return Boolean(this.hasImportedProject && state.project?.floorPlan && state.construction);
    }

    get grid() {
        return state.project.floorPlan.grid;
    }

    get visible() {
        return !byId('builder').classList.contains('hidden');
    }

    get here() {
        return rules.toIndex(this.position.x, this.position.y);
    }

    blocked = index => rules.isBlocked(this.grid, this.built, index);

    reset() {
        if (state.project?.project?.id && state.project.project.id === this.importedProjectId) {
            this.hasImportedProject = true;
        }
        this.path = [];
        this.work = null;
        this.arrival = null;
        this.auto = false;
        this.cursor.clear();

        this.depotLayer.visible = this.ready;
        this.worker.container.visible = this.ready;

        if (!this.ready) {
            this.plan.draw([]);
            this.renderHUD();
            return;
        }

        this.built = new Set(state.construction.built);
        this.depot = rules.findDepot(this.grid);
        this.position = rules.toXY(this.depot);
        this.facing = [1, 0];

        const depot = rules.toXY(this.depot);
        this.depotLayer.position.set(depot.x * tileSize, depot.y * tileSize);

        this.worker.place(this.position.x, this.position.y);
        this.worker.face(...this.facing);

        this.plan.draw(this.grid, this.built);
        this.renderHUD();
        this.say(rules.pendingCells(this.grid, this.built).length
            ? 'Pegue materiais no depósito (M) com a tecla E.'
            : '🏆 Construção finalizada!');
    }

    /* ---------- Entrada do jogador ---------- */

    bindKeyboard() {
        window.addEventListener('keydown', event => {
            const typing = event.target.closest?.('input, textarea, select');

            if (!this.visible || !this.ready || typing || event.ctrlKey || event.metaKey) return;

            const direction = DIRECTIONS[event.code];

            if (direction) {
                event.preventDefault();
                if (event.repeat) return;

                this.stopAutomation();

                if (event.shiftKey) {
                    this.turn(direction); // Shift vira sem andar
                    return;
                }

                this.held = [...this.held.filter(code => code !== event.code), event.code];
                this.step(direction);
                this.cooldown = BUILDER_CONFIG.stepMs * 1.5;
            } else if (event.code === 'KeyE' || event.code === 'Space') {
                event.preventDefault();
                if (event.repeat) return;

                this.stopAutomation();
                this.interact();
            }
        });

        window.addEventListener('keyup', event => {
            this.held = this.held.filter(code => code !== event.code);
        });

        window.addEventListener('blur', () => { this.held = []; });
    }

    bindControls(app) {
        app.stage.on('pointerdown', event => {
            const cell = cellFromEvent(event);

            if (!this.ready || !cell) return;

            this.stopAutomation();
            this.walkTo(rules.toIndex(cell.x, cell.y));
        });

        const button = (id, action) => {
            byId(id).addEventListener('click', event => {
                event.currentTarget.blur();

                if (!this.ready) {
                    notify('Importe uma planta primeiro.');
                    return;
                }

                action();
            });
        };

        button('build-selected', () => {
            this.stopAutomation();
            this.interact();
        });

        button('build-all', () => {
            const enable = !this.auto;

            this.stopAutomation();
            this.auto = enable;
            this.renderHUD();
        });

        button('request-deadline-extension', () => {
            if (this.work) {
                notify('Aguarde a conclusão do elemento em construção antes de negociar o prazo.');
                return;
            }

            this.stopAutomation();
            const result = rules.requestDeadlineExtension(
                state.construction,
                state.project
            );

            if (!result.ok) {
                notify(result.reason);
                return;
            }

            persist();
            this.renderHUD();
            notify(`Prazo ampliado em ${result.terms.days} dias por $${result.terms.cost}.`);
        });

        button('fast-build-toggle', () => {
            this.stopAutomation();
            state.construction.fastMode = !state.construction.fastMode;
            persist();
            this.renderHUD();
            notify(state.construction.fastMode
                ? 'Aceleração ativada para os próximos elementos.'
                : 'Aceleração desativada.');
        });

        button('export-construction', () => {
            exportProject(state.project, 'obra', state.construction);
            notify('Progresso exportado!');
        });

        byId('builder-import').addEventListener('change', async event => {
            const input = event.target;
            const file = input.files[0];

            if (!file) return;

            try {
                loadProject(await readJSONFile(file));
                this.importedProjectId = state.project.project.id;
                this.hasImportedProject = true;
                sessionStorage.setItem('houseBuilder_builderProject', this.importedProjectId);
                this.reset();
                notify('Planta importada!');
            } catch (error) {
                alert(`Erro ao importar JSON: ${error.message}`);
            } finally {
                input.value = '';
            }
        });
    }

    stopAutomation() {
        const wasAuto = this.auto;

        this.path = [];
        this.arrival = null;
        this.auto = false;

        if (wasAuto) this.renderHUD();
    }

    /* ---------- Movimento ---------- */

    turn(direction) {
        this.work = null;
        this.facing = direction;
        this.worker.face(...direction);
    }

    step(direction) {
        this.turn(direction);

        const x = this.position.x + direction[0];
        const y = this.position.y + direction[1];

        if (!rules.inBounds(x, y) || this.blocked(rules.toIndex(x, y))) return;

        this.position = { x, y };
        this.worker.moveTo(x, y);
    }

    faceCell(index) {
        const { x, y } = rules.toXY(index);
        const direction = [x - this.position.x, y - this.position.y];

        if (direction[0] || direction[1]) this.turn(direction);
    }

    walkTo(target) {
        const interactive = target === this.depot
            || (rules.typeAt(this.grid, target) && !this.built.has(target));

        const isGoal = interactive
            ? index => rules.neighbors(target).includes(index)
            : index => index === target;

        const path = rules.findPath(this.here, isGoal, this.blocked);

        if (!path) {
            notify('Não há caminho até aí.');
            return;
        }

        this.work = null;
        this.path = path;
        this.arrival = interactive ? () => this.faceCell(target) : null;
    }

    // Célula à frente e se não houver o que fazer a célula sob os pés
    targetCell() {
        const x = this.position.x + this.facing[0];
        const y = this.position.y + this.facing[1];
        const front = rules.inBounds(x, y) ? rules.toIndex(x, y) : null;

        const useful = index => index !== null && (index === this.depot
            || (rules.typeAt(this.grid, index) && !this.built.has(index)));

        if (useful(front)) return front;

        return useful(this.here) ? this.here : null;
    }

    check(target, player = this.here) {
        return rules.checkBuild({
            grid: this.grid,
            construction: state.construction,
            built: this.built,
            player,
            depot: this.depot,
            target,
            accelerated: state.construction.fastMode
        });
    }

    interact() {
        if (this.work) return;

        const target = this.targetCell();

        const atDepot = this.here === this.depot || target === this.depot;
        const canRefill = state.construction.bag < BUILDER_CONFIG.bagCapacity
            && state.construction.stock > 0;
        const canBuild = target !== null
            && rules.typeAt(this.grid, target)
            && !this.built.has(target);

        if (atDepot && canRefill) {
            this.refill();
        } else if (canBuild) {
            this.startWork(target);
        } else if (atDepot) {
            this.refill();
        } else {
            this.say('Fique de frente para um tile da planta.');
        }
    }

    refill() {
        const amount = rules.refillBag(state.construction);

        this.say(amount
            ? `+${amount} materiais na mochila.`
            : state.construction.stock ? 'A mochila já está cheia.' : 'O depósito está vazio!');

        persist();
        this.renderHUD();
    }

    startWork(target) {
        const result = this.check(target);

        if (!result.ok) {
            this.say(result.reason);
            return false;
        }

        const type = rules.typeAt(this.grid, target);
        const accelerated = state.construction.fastMode;

        this.faceCell(target);
        this.work = {
            target,
            accelerated,
            elapsed: 0,
            duration: type.days * BUILDER_CONFIG.workMs * (accelerated ? 0.5 : 1)
        };
        this.say(`Construindo ${type.name.toLowerCase()}...`);

        return true;
    }

    finishWork() {
        const { target, accelerated } = this.work;
        this.work = null;

        rules.applyBuild(this.grid, state.construction, target, accelerated);
        this.built.add(target);
        delete state.project.clientReview;

        const left = rules.pendingCells(this.grid, this.built).length;
        state.project.project.status = left ? 'construction-in-progress' : 'built';

        persist();
        this.plan.draw(this.grid, this.built);

        if (!left) {
            this.auto = false;
            state.construction.completedAt = new Date().toISOString();
            persist();
            this.say('🏆 Construção finalizada!');
            notify('Casa construída!');
        } else {
            this.say(`${rules.typeAt(this.grid, target).name} pronto(a)!`);
        }

        this.renderHUD();
    }

    /* ---------- Ajudante automático ---------- */

    planAutoAction() {
        const { construction } = state;
        const pending = new Set(rules.pendingCells(this.grid, this.built));
        let needMaterials = false;

        for (const target of rules.explore(this.here, this.blocked).order) {
            if (!pending.has(target)) continue;

            const type = rules.typeAt(this.grid, target);

            if (construction.money < rules.buildCost(type, construction.fastMode)) continue;

            if (construction.bag < type.materials) {
                needMaterials ||= construction.bag + construction.stock >= type.materials;
                continue;
            }

            const beside = index => rules.neighbors(target).includes(index);
            const path = rules.findPath(this.here, beside, this.blocked);

            if (!path || !this.check(target, path.at(-1) ?? this.here).ok) continue;

            this.path = path;
            this.arrival = () => this.startWork(target);
            return;
        }

        const toDepot = rules.findPath(this.here, i => i === this.depot, this.blocked);

        if (needMaterials) {
            this.path = toDepot ?? [];
            this.arrival = () => this.refill();
        } else if (toDepot?.length) {
            this.path = toDepot; // tenta de novo a partir do depósito
        } else {
            this.auto = false;
            this.say(pending.size
                ? 'Ajudante parado: faltam recursos para continuar.'
                : 'Não há mais nada para construir.');
            this.renderHUD();
        }
    }

    /* ---------- Loop do jogo ---------- */

    update(deltaMS) {
        if (!this.ready || !this.visible) {
            this.held = [];
            return;
        }

        this.worker.update(deltaMS);
        this.cooldown -= deltaMS;

        if (this.work) {
            this.work.elapsed += deltaMS;

            if (this.work.elapsed >= this.work.duration) this.finishWork();
        } else if (this.cooldown <= 0) {
            this.nextMove();
        }

        this.drawCursor();
    }

    nextMove() {
        if (this.held.length) {
            this.step(DIRECTIONS[this.held.at(-1)]);
        } else if (this.path.length) {
            const { x, y } = rules.toXY(this.path.shift());
            this.step([x - this.position.x, y - this.position.y]);
        } else if (this.arrival) {
            const action = this.arrival;
            this.arrival = null;
            action();
        } else if (this.auto) {
            this.planAutoAction();
        } else {
            return;
        }

        this.cooldown = BUILDER_CONFIG.stepMs;
    }

    drawCursor() {
        this.cursor.clear();

        const target = this.work ? this.work.target : this.targetCell();

        if (target === null) return;

        const { x, y } = rules.toXY(target);
        const ok = this.work || target === this.depot || this.check(target).ok;

        this.cursor
            .rect(x * tileSize + 1, y * tileSize + 1, tileSize - 2, tileSize - 2)
            .stroke({ color: ok ? 0x83d69b : 0xec8585, width: 2 });

        if (this.work) {
            const ratio = Math.min(1, this.work.elapsed / this.work.duration);

            this.cursor
                .rect(x * tileSize + 2, y * tileSize + tileSize - 6, tileSize - 4, 4)
                .fill(0x101722)
                .rect(x * tileSize + 2, y * tileSize + tileSize - 6, (tileSize - 4) * ratio, 4)
                .fill(0xffd23f);
        }
    }

    /* ---------- Painel lateral ---------- */

    say(message) {
        byId('construction-message').textContent = message;
    }

    renderHUD() {
        const construction = this.ready ? state.construction : null;
        const total = this.ready ? rules.planCells(this.grid).length : 0;
        const done = construction?.built.length ?? 0;
        const percentage = total ? Math.round(done / total * 100) : 0;
        const days = rules.daysFrom(construction?.effort ?? 0);

        byId('resource-money').textContent = `$${construction?.money ?? 0}`;
        byId('resource-materials').textContent =
            `${construction?.bag ?? 0}/${BUILDER_CONFIG.bagCapacity}`;
        byId('resource-days').textContent = `${days}d`;
        byId('construction-progress').style.width = `${percentage}%`;
        byId('progress-label').textContent = `${percentage}% concluído (${done}/${total})`;
        byId('build-all').textContent = this.auto ? 'Parar ajudante' : 'Ajudante automático';
        this.renderClientFeedback();

        const status = byId('builder-status');
        const info = byId('construction-info');
        const extensionButton = byId('request-deadline-extension');
        const fastBuildButton = byId('fast-build-toggle');

        if (!this.ready) {
            status.textContent = 'Aguardando planta';
            info.textContent = 'Importe uma planta para começar.';
            byId('construction-options-info').textContent =
                'Importe uma planta para negociar o prazo ou acelerar a construção.';
            extensionButton.disabled = true;
            extensionButton.textContent = 'Solicitar extensão de prazo';
            fastBuildButton.disabled = true;
            fastBuildButton.textContent = 'Ativar aceleração';
            this.say('Importe uma planta ou conclua uma no arquiteto.');
            return;
        }

        const extensionTerms = rules.deadlineExtensionTerms(state.project);
        const effectiveDeadline = state.project.client.deadline
            + construction.deadlineExtension;
        const optionsInfo = byId('construction-options-info');
        extensionButton.disabled = construction.extensionUsed;
        extensionButton.textContent = construction.extensionUsed
            ? `Extensão solicitada (+${construction.deadlineExtension} dias)`
            : `Solicitar +${extensionTerms.days} dias ($${extensionTerms.cost})`;
        fastBuildButton.disabled = false;
        fastBuildButton.textContent = construction.fastMode
            ? 'Desativar aceleração'
            : 'Acelerar próximos elementos (+50% custo, metade do tempo)';
        optionsInfo.textContent = construction.extensionUsed
            ? `Extensão de ${construction.deadlineExtension} dias usada por $${construction.extensionCost}. A aceleração custa 50% a mais por elemento e reduz seu tempo pela metade.`
            : `Uma extensão de ${extensionTerms.days} dias custa $${extensionTerms.cost}. A aceleração custa 50% a mais por elemento e reduz seu tempo pela metade.`;

        status.textContent = total && done === total
            ? 'Concluída'
            : this.auto ? 'Ajudante trabalhando' : 'Em obra';

        const { project, client } = state.project;
        const needed = rules.requiredResources(
            this.grid,
            this.built,
            construction.fastMode
        );
        const lacking = needed.money > construction.money
            || needed.materials > construction.bag + construction.stock;

        info.innerHTML = `
            <strong>${escapeHTML(project.name)}</strong><br>
            Estoque no depósito: ${construction.stock}<br>
            Falta: $${needed.money} e ${needed.materials} materiais<br>
            Prazo: ${effectiveDeadline} dias
            ${construction.extensionUsed
                ? `(original: ${client.deadline} + ${construction.deadlineExtension} negociados)`
                : '(original)'}<br>
            ${construction.fastMode
                ? '<span class="warning">Aceleração ativa: +50% no custo dos próximos elementos.</span><br>'
                : ''}
            ${construction.acceleratedTiles
                ? `Elementos acelerados: ${construction.acceleratedTiles}<br>`
                : ''}
            ${days > effectiveDeadline
                ? '<span class="bad">Prazo ultrapassado!</span>'
                : '<span class="good">Dentro do prazo</span>'}
            ${lacking ? '<br><span class="warning">Recursos não bastam para a planta toda.</span>' : ''}
        `;
    }

    renderClientFeedback() {
        const feedback = byId('client-feedback');
        const review = state.project?.clientReview;

        if (!review) {
            feedback.textContent = '';
            feedback.classList.add('hidden');
            return;
        }

        const decision = review.decision === 'approved'
            ? 'Obra aprovada pelo cliente.'
            : 'Ajustes solicitados pelo cliente.';
        feedback.textContent = `${decision} ${review.notes || 'Consulte a resposta do cliente no JSON importado.'}`;
        feedback.classList.remove('hidden');
    }
}
