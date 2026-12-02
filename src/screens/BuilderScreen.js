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

const createHelperState = () => ({
    position: null,
    path: [],
    phase: 'idle',
    cooldown: 0,
    task: null,
    workElapsed: 0,
    workDuration: 0
});

export class BuilderScreen {
    constructor(app) {
        this.plan = new PlanRenderer();
        this.depotLayer = this.createDepot();
        this.cursor = new Graphics();
        this.worker = new WorkerSprite();
        this.helperWorkers = [0x4a90d9, 0x55a86b, 0xb16bc3]
            .map(color => new WorkerSprite(color));

        app.stage.addChild(
            this.plan.container,
            this.depotLayer,
            this.cursor,
            this.worker.container,
            ...this.helperWorkers.map(worker => worker.container)
        );

        this.held = [];    // teclas de direção pressionadas
        this.path = [];    // caminho a percorrer
        this.cooldown = 0; // tempo até o próximo passo
        this.work = null;  // construção em andamento
        this.arrival = null;
        this.auto = false;
        this.helperAuto = false;
        this.hasImportedProject = false;
        this.importedProjectId = sessionStorage.getItem('houseBuilder_builderProject');
        this.helperAgents = Array.from(
            { length: BUILDER_CONFIG.maxHelpers },
            createHelperState
        );
        this.helperScanCooldown = 0;

        this.bindKeyboard();
        this.bindControls(app);

        app.ticker.add(ticker => this.update(ticker.deltaMS));

        subscribe(() => this.reset(true));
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

    reset(preserveAutomation = false) {
        if (state.project?.project?.id && state.project.project.id === this.importedProjectId) {
            this.hasImportedProject = true;
        }
        this.path = [];
        this.work = null;
        this.arrival = null;
        if (!preserveAutomation) {
            this.auto = false;
            this.helperAuto = false;
        }
        if (!preserveAutomation) {
            this.helperAgents.forEach((helper, index) => {
                this.helperAgents[index] = Object.assign(helper, createHelperState());
            });
            this.helperScanCooldown = 0;
        }
        this.cursor.clear();

        this.depotLayer.visible = this.ready;
        this.worker.container.visible = this.ready;
        this.helperWorkers.forEach(worker => {
            worker.container.visible = false;
            worker.setWorkProgress(null);
        });

        if (!this.ready) {
            this.depot = null;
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
        this.renderHelpers();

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
            const enable = !(this.auto || this.helperAuto);

            this.stopAutomation();
            this.auto = enable;
            this.helperAuto = enable;

            if (!enable) this.stopHiredHelpers();

            this.renderHUD();
        });

        button('hire-helper', () => {
            const result = rules.hireHelper(state.construction, state.project);

            if (!result.ok) {
                notify(result.reason);
                return;
            }

            persist();
            this.helperAuto = true;
            this.renderHUD();
            notify(`Ajudante contratado por $${result.terms.cost}. Ele vai ao depósito e construirá elementos automaticamente.`);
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
                this.stopAutomation();
                this.helperAuto = false;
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

    stopHiredHelpers() {
        this.helperAuto = false;

        for (let index = 0; index < state.construction?.helpers; index++) {
            this.cancelHelperTask(index);
        }

        this.helperScanCooldown = 0;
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
        if (this.helperAgents.some(helper => helper.task?.target === target)) {
            return { ok: false, reason: 'Um ajudante já está trabalhando nesse elemento.' };
        }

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
        const reservedStock = this.reservedHelperStock();
        const amount = rules.refillBag(state.construction, reservedStock);

        this.say(amount
            ? `+${amount} materiais na mochila.`
            : state.construction.bag >= BUILDER_CONFIG.bagCapacity
                ? 'A mochila já está cheia.'
                : state.construction.stock > reservedStock
                    ? 'Não há espaço suficiente na mochila.'
                    : 'O estoque está vazio ou reservado para os ajudantes.');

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
            duration: type.days * BUILDER_CONFIG.workMs
                * (accelerated ? 0.5 : 1)
                / rules.workforceSize(state.construction)
        };
        byId('hire-helper').disabled = true;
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

    findHelperTarget(helper, helperIndex) {
        const { construction } = state;
        const reserved = this.helperAgents
            .map(agent => agent.task)
            .filter(Boolean);
        const reservedTargets = new Set(reserved.map(task => task.target));
        let reservedMoney = reserved.reduce((sum, task) => sum + task.cost, 0);

        if (this.work) {
            reservedTargets.add(this.work.target);
            reservedMoney += rules.buildCost(
                rules.typeAt(this.grid, this.work.target),
                this.work.accelerated
            );
        }

        for (const target of rules.pendingCells(this.grid, this.built)) {
            if (reservedTargets.has(target)) continue;

            const type = rules.typeAt(this.grid, target);
            const accelerated = construction.fastMode;
            const cost = rules.buildCost(type, accelerated);
            const materials = type.materials;
            const helperBag = construction.helperBags[helperIndex] ?? 0;
            const stockMaterials = Math.max(0, materials - helperBag);

            if (construction.money - reservedMoney < cost) continue;
            if (construction.stock - this.reservedHelperStock() < stockMaterials) continue;

            const needsRefill = helperBag < materials;
            const pathToDepot = needsRefill
                ? rules.findPath(
                    helper.position,
                    index => index === this.depot,
                    this.blocked
                )
                : null;
            if (needsRefill && pathToDepot === null) continue;

            const routeStart = needsRefill ? this.depot : helper.position;
            const pathToTarget = rules.findPath(
                routeStart,
                index => rules.neighbors(target).includes(index),
                this.blocked
            );
            if (pathToTarget === null) continue;

            const result = rules.checkBuild({
                grid: this.grid,
                construction: {
                    ...construction,
                    money: construction.money - reservedMoney,
                    bag: materials
                },
                built: this.built,
                player: routeStart,
                depot: this.depot,
                target,
                accelerated
            });

            if (!result.ok) continue;

            return {
                target,
                accelerated,
                cost,
                materials,
                stockMaterials,
                needsRefill,
                pathToDepot,
                pathToTarget,
                type
            };
        }

        return null;
    }

    reservedHelperStock(excludeIndex = -1) {
        const helperReservations = this.helperAgents.reduce((total, helper, index) =>
            total + (index !== excludeIndex ? helper.task?.stockMaterials ?? 0 : 0),
        0);
        const playerMaterials = this.work
            ? rules.typeAt(this.grid, this.work.target).materials
            : 0;
        const playerStock = Math.max(0, playerMaterials - state.construction.bag);

        return helperReservations + playerStock;
    }

    collectHelperMaterials(index) {
        const helper = this.helperAgents[index];
        const task = helper.task;

        if (!task) return;

        const amount = rules.refillHelperBag(
            state.construction,
            index,
            this.reservedHelperStock(index)
        );
        const bag = state.construction.helperBags[index];

        if (amount) {
            task.stockMaterials = 0;
            persist();
            this.renderHUD();
            this.say(`Ajudante ${index + 1} pegou ${amount} materiais. Mochila: ${bag}/${BUILDER_CONFIG.bagCapacity}.`);
        }

        if (bag < task.materials) {
            this.cancelHelperTask(index);
            this.say(`Ajudante ${index + 1} está sem materiais para continuar.`);
            this.renderHUD();
            return;
        }

        helper.phase = 'to-target';
        helper.path = task.pathToTarget ?? rules.findPath(
            helper.position,
            position => rules.neighbors(task.target).includes(position),
            this.blocked
        );

        if (helper.path === null) this.cancelHelperTask(index);
    }

    cancelHelperTask(index) {
        const helper = this.helperAgents[index];
        helper.path = [];
        helper.phase = 'idle';
        helper.task = null;
        helper.workElapsed = 0;
        helper.workDuration = 0;
        this.helperWorkers[index].setWorkProgress(null);
    }

    startHelperWork(index) {
        const helper = this.helperAgents[index];
        const worker = this.helperWorkers[index];
        const { target, accelerated } = helper.task;

        if (this.built.has(target)) {
            this.cancelHelperTask(index);
            return;
        }

        const type = rules.typeAt(this.grid, target);
        if ((state.construction.helperBags[index] ?? 0) < type.materials) {
            this.cancelHelperTask(index);
            this.say(`Ajudante ${index + 1} está sem materiais para continuar.`);
            return;
        }

        const { x, y } = rules.toXY(target);
        const current = rules.toXY(helper.position);
        worker.face(x - current.x, y - current.y);
        helper.phase = 'building';
        helper.workElapsed = 0;
        helper.workDuration = type.days * BUILDER_CONFIG.workMs
            * (accelerated ? 0.5 : 1)
            / rules.workforceSize(state.construction);
        worker.setWorkProgress(0);
        this.say(`Ajudante construindo ${type.name.toLowerCase()}...`);
        this.renderHUD();
    }

    stepHelper(index) {
        const helper = this.helperAgents[index];
        const worker = this.helperWorkers[index];

        if (helper.path.length) {
            const next = helper.path.shift();

            if (this.blocked(next)) {
                this.cancelHelperTask(index);
                return;
            }

            const { x, y } = rules.toXY(next);
            const current = rules.toXY(helper.position);
            worker.face(x - current.x, y - current.y);
            helper.position = next;
            worker.moveTo(x, y);
            helper.cooldown = BUILDER_CONFIG.stepMs;
            return;
        }

        if (helper.phase === 'to-depot') {
            this.collectHelperMaterials(index);
            if (helper.phase !== 'to-target') return;
            if (helper.path.length) return;
        }

        if (helper.phase === 'to-target') this.startHelperWork(index);
    }

    finishHelperWork(index) {
        const helper = this.helperAgents[index];
        const task = helper.task;
        this.cancelHelperTask(index);

        if (!task || this.built.has(task.target)) return;

        const result = rules.applyHelperBuild(
            this.grid,
            state.construction,
            this.built,
            helper.position,
            this.depot,
            index,
            task.target,
            task.accelerated
        );

        if (!result.ok) {
            this.say(`Ajudante aguardando recursos: ${result.reason}`);
            this.renderHUD();
            return;
        }

        delete state.project.clientReview;
        const left = rules.pendingCells(this.grid, this.built).length;
        state.project.project.status = left ? 'construction-in-progress' : 'built';

        if (!left) {
            state.construction.completedAt = new Date().toISOString();
            notify('Os ajudantes concluíram a construção!');
        }

        persist();
        this.plan.draw(this.grid, this.built);
        this.say(`Ajudante concluiu ${result.type.name.toLowerCase()}.`);
        this.renderHUD();
    }

    updateHiredHelpers(deltaMS) {
        const count = state.construction.helpers;

        for (let index = 0; index < count; index++) {
            const helper = this.helperAgents[index];
            const worker = this.helperWorkers[index];
            worker.update(deltaMS);

            if (!helper.task) continue;
            if (this.built.has(helper.task.target)) {
                this.cancelHelperTask(index);
                continue;
            }

            if (helper.phase === 'building') {
                helper.workElapsed += deltaMS;
                worker.setWorkProgress(
                    Math.min(1, helper.workElapsed / helper.workDuration)
                );
                if (helper.workElapsed >= helper.workDuration) this.finishHelperWork(index);
            } else {
                helper.cooldown -= deltaMS;
                if (helper.cooldown <= 0) this.stepHelper(index);
            }
        }

        this.helperScanCooldown -= deltaMS;
        if (!this.helperAuto || this.helperScanCooldown > 0) return;
        this.helperScanCooldown = BUILDER_CONFIG.workMs;

        let assigned = false;

        for (let index = 0; index < count; index++) {
            const helper = this.helperAgents[index];
            if (helper.task) continue;

            const assignment = this.findHelperTarget(helper, index);
            if (!assignment) break;

            helper.task = assignment;
            helper.path = assignment.needsRefill
                ? assignment.pathToDepot
                : assignment.pathToTarget;
            helper.phase = assignment.needsRefill ? 'to-depot' : 'to-target';
            helper.cooldown = 0;
            assigned = true;
        }

        if (assigned) this.renderHUD();
    }

    /* ---------- Ajudante automático ---------- */

    planAutoAction() {
        const { construction } = state;
        const pending = new Set(rules.pendingCells(this.grid, this.built));
        let needMaterials = false;
        const availableStock = Math.max(
            0,
            construction.stock - this.reservedHelperStock()
        );

        for (const target of rules.explore(this.here, this.blocked).order) {
            if (!pending.has(target)) continue;

            const type = rules.typeAt(this.grid, target);

            if (construction.money < rules.buildCost(type, construction.fastMode)) continue;

            if (construction.bag < type.materials) {
                needMaterials ||= construction.bag + availableStock >= type.materials;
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
        this.updateHiredHelpers(deltaMS);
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

        this.renderHelpers();
        byId('resource-money').textContent = `$${construction?.money ?? 0}`;
        byId('resource-materials').textContent =
            `${construction?.bag ?? 0}/${BUILDER_CONFIG.bagCapacity}`;
        byId('resource-days').textContent = `${days}d`;
        byId('construction-progress').style.width = `${percentage}%`;
        byId('progress-label').textContent = `${percentage}% concluído (${done}/${total})`;
        byId('build-all').textContent =
            this.auto || this.helperAuto ? 'Parar ajudante' : 'Ajudante automático';
        this.renderClientFeedback();

        const status = byId('builder-status');
        const info = byId('construction-info');
        const extensionButton = byId('request-deadline-extension');
        const fastBuildButton = byId('fast-build-toggle');
        const hireButton = byId('hire-helper');

        if (!this.ready) {
            status.textContent = 'Aguardando planta';
            info.textContent = 'Importe uma planta para começar.';
            byId('construction-options-info').textContent =
                'Importe uma planta para negociar o prazo ou acelerar a construção.';
            byId('builder-learning-feedback').textContent =
                'GPR: importe um plano para acompanhar recursos, progresso e prazo.';
            extensionButton.disabled = true;
            extensionButton.textContent = 'Solicitar extensão de prazo';
            fastBuildButton.disabled = true;
            fastBuildButton.textContent = 'Ativar aceleração';
            hireButton.disabled = true;
            hireButton.textContent = 'Contratar ajudante';
            byId('helper-info').textContent =
                'Após importar uma planta, os ajudantes caminham até o depósito e percorrem a obra para construir.';
            this.say('Importe uma planta ou conclua uma no arquiteto.');
            return;
        }

        const helperTerms = rules.helperHireTerms(state.project);
        const helpersAtLimit = construction.helpers >= BUILDER_CONFIG.maxHelpers;
        const constructionComplete = total > 0 && done === total;
        const helperBackpacks = construction.helperBags
            .slice(0, construction.helpers)
            .map((materials, index) => `A${index + 1}: ${materials}/${BUILDER_CONFIG.bagCapacity}`)
            .join(' · ');
        hireButton.disabled = helpersAtLimit || constructionComplete || Boolean(this.work);
        hireButton.textContent = helpersAtLimit
            ? `Equipe completa (${construction.helpers} ajudantes)`
            : constructionComplete
                ? 'Construção concluída'
                : this.work
                    ? 'Aguarde a conclusão do elemento'
                : `Contratar ajudante ($${helperTerms.cost})`;
        byId('helper-info').textContent =
            `Cada ajudante custa ${helperTerms.cost} (2,5% do orçamento, arredondado para cima). Eles caminham até o depósito, abastecem a própria mochila e percorrem a planta para construir. Mochilas: ${helperBackpacks || 'nenhuma'}. Equipe: você + ${construction.helpers} ajudante(s), máximo de ${BUILDER_CONFIG.maxHelpers}.`;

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
            : this.auto ? 'Ajudante automático trabalhando'
                : this.helperAuto && this.helperAgents.some(helper => helper.task) ? 'Equipe auxiliando'
                    : 'Em obra';

        const { project, client } = state.project;
        const needed = rules.requiredResources(
            this.grid,
            this.built,
            construction.fastMode
        );
        const lacking = needed.money > construction.money
            || needed.materials > construction.bag
                + construction.stock
                + construction.helperBags.reduce((total, materials) => total + materials, 0);
        const learningFeedback = byId('builder-learning-feedback');

        if (days > effectiveDeadline) {
            learningFeedback.textContent = construction.extensionUsed
                ? 'GPR: o prazo negociado também foi ultrapassado. Revise o escopo e os recursos antes de continuar.'
                : 'GPR: o acompanhamento mostra atraso. A extensão disponível troca parte do orçamento por mais prazo.';
        } else if (lacking) {
            learningFeedback.textContent = 'GPR: os recursos restantes não cobrem o trabalho pendente. Revise o escopo ou desative a aceleração para reduzir custos.';
        } else if (construction.fastMode) {
            learningFeedback.textContent = 'GPR: aceleração reduz o tempo dos próximos elementos, mas aumenta seus custos. Acompanhe o saldo para evitar falta de recursos.';
        } else {
            learningFeedback.textContent = 'MR-MPS-SW (ciclo simplificado) e GPR: compare progresso, prazo e recursos com o plano e ajuste as decisões conforme os resultados.';
        }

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
            Equipe: você + ${construction.helpers} ajudante(s)<br>
            ${days > effectiveDeadline
                ? '<span class="bad">Prazo ultrapassado!</span>'
                : '<span class="good">Dentro do prazo</span>'}
            ${lacking ? '<br><span class="warning">Recursos não bastam para a planta toda.</span>' : ''}
        `;
    }

    renderHelpers() {
        const hired = this.ready ? state.construction.helpers : 0;
        const depotReady = this.depot !== null && this.depot !== undefined;
        const startPositions = depotReady
            ? rules.explore(this.depot, this.blocked).order.sort((a, b) => {
                const aPos = rules.toXY(a);
                const bPos = rules.toXY(b);
                const depotPos = rules.toXY(this.depot);
                const distance = pos =>
                    Math.abs(pos.x - depotPos.x) + Math.abs(pos.y - depotPos.y);

                return distance(aPos) - distance(bPos);
            })
            : [];

        this.helperWorkers.forEach((worker, index) => {
            const helper = this.helperAgents[index];
            const visible = Boolean(depotReady && index < hired);

            worker.container.visible = visible;

            if (visible && helper.position === null) {
                const occupied = new Set([
                    this.depot,
                    ...this.helperAgents
                        .slice(0, index)
                        .map(other => other.position)
                        .filter(position => position !== null)
                ]);
                helper.position = startPositions.find(position => !occupied.has(position))
                    ?? this.depot;
                const { x, y } = rules.toXY(helper.position);
                worker.place(x, y);
            }
        });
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
