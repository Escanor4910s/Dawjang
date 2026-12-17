-- DawJang Dragon V2 — GPU Particle Emitter & Pointer Gaze/Tap Controller
-- Strictly adheres to Rive enableSettling: returns false in advance() when idle (0% CPU).
-- Body posture, reactions, 2.5D Joystick parallax, clipped blink, Solos & visemes run
-- natively in the 6-layer State Machine DragonSM_v2 (scene.rml).

type Particle = {
    kind: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    drag: number,
    rot: number,
    vrot: number,
    size: number,
    age: number,
    life: number,
    r: number,
    g: number,
    b: number,
    additive: boolean,
}

type DragonFxController = {
    context: Context?,
    size: Vector,
    particles: { Particle },
    emitAccum: number,
    seed: number,

    -- Pointer gaze easing toward Joystick lookX / lookY
    pointerActive: boolean,
    targetLookX: number,
    targetLookY: number,
    smoothLookX: number,
    smoothLookY: number,
    pointerDirty: boolean,

    -- ViewModel bindings (DragonStateV2)
    vmStance: PropertyEnum?,
    vmProp: PropertyEnum?,
    vmLookX: Property<number>?,
    vmLookY: Property<number>?,
    vmTriggerReact: PropertyTrigger?,
    vmTriggerFanfare: PropertyTrigger?,
    vmTriggerWrong: PropertyTrigger?,
    vmAccent: Property<number>?,

    -- Reusable paints
    fillPaint: Paint,
    glowPaint: Paint,
    strokePaint: Paint,
}

local function clamp(v: number, lo: number, hi: number): number
    if v < lo then return lo end
    if v > hi then return hi end
    return v
end

-- Deterministic fast PRNG for reproducible --screenshot runs
local function rand(self: DragonFxController): number
    self.seed = (self.seed * 1664525 + 1013904223) % 4294967296
    return self.seed / 4294967296
end

local function randRange(self: DragonFxController, lo: number, hi: number): number
    return lo + rand(self) * (hi - lo)
end

local function wake(self: DragonFxController)
    if self.context ~= nil then
        self.context:markNeedsUpdate()
    end
end

local function spawnEmber(self: DragonFxController)
    if #self.particles >= 42 then return end
    -- MouthEmitterAnchor in 3/4 view (outside right snout, clear of cheek!)
    local ox = 334 + randRange(self, -2, 12)
    local oy = 258 + randRange(self, -6, 6)
    local speed = randRange(self, 82, 172)
    local angle = randRange(self, -0.42, 0.20)
    local hot = rand(self)
    local r = 255
    local g = if hot > 0.55 then 224 elseif hot > 0.22 then 154 else 92
    local b = if hot > 0.55 then 104 elseif hot > 0.22 then 48 else 28
    table.insert(self.particles, {
        kind = 'ember',
        x = ox,
        y = oy,
        vx = math.cos(angle) * speed,
        vy = math.sin(angle) * speed - randRange(self, 18, 45),
        gravity = -110, -- buoyant upward rise
        drag = 1.6,
        rot = randRange(self, 0, 6.28),
        vrot = randRange(self, -4, 4),
        size = randRange(self, 4.5, 10.5),
        age = 0,
        life = randRange(self, 0.38, 0.72),
        r = r,
        g = g,
        b = b,
        additive = true,
    })
end

local function spawnFanfareCone(self: DragonFxController, fromTrumpet: boolean)
    local count = if fromTrumpet then 24 else 18
    local ox = if fromTrumpet then 396 else 244
    local oy = if fromTrumpet then 204 else 238

    for i = 1, count do
        if #self.particles >= 56 then break end
        local angle = if fromTrumpet
            then randRange(self, -0.88, 0.30)
            else (i / count) * 6.28318 + randRange(self, -0.18, 0.18)
        local speed = if fromTrumpet
            then randRange(self, 125, 275)
            else randRange(self, 80, 175)
        -- For non-trumpet fanfare (e.g. LevelUp), spawn in an outer halo ring so the dragon's face stays 100% clear!
        local spawnX = if fromTrumpet then ox + randRange(self, -5, 5) else ox + math.cos(angle) * randRange(self, 118, 146)
        local spawnY = if fromTrumpet then oy + randRange(self, -5, 5) else oy + math.sin(angle) * randRange(self, 112, 138)
        local palette = i % 3
        local r = if palette == 0 then 255 elseif palette == 1 then 64 else 245
        local g = if palette == 0 then 209 elseif palette == 1 then 220 else 142
        local b = if palette == 0 then 74 elseif palette == 1 then 156 else 72

        table.insert(self.particles, {
            kind = if i % 2 == 0 then 'star' else 'spark',
            x = spawnX,
            y = spawnY,
            vx = math.cos(angle) * speed,
            vy = math.sin(angle) * speed - (if fromTrumpet then 28 else 42),
            gravity = if fromTrumpet then 195 else 90,
            drag = 1.25,
            rot = randRange(self, 0, 6.28),
            vrot = randRange(self, -7.5, 7.5),
            size = randRange(self, 6.5, 13.0),
            age = 0,
            life = randRange(self, 0.55, 1.05),
            r = r,
            g = g,
            b = b,
            additive = false,
        })
    end
end

local function spawnReactBurst(self: DragonFxController)
    for i = 1, 12 do
        if #self.particles >= 48 then break end
        local angle = (i / 12) * 6.28318 + randRange(self, -0.22, 0.22)
        local speed = randRange(self, 65, 135)
        local gold = i % 2 == 0
        table.insert(self.particles, {
            kind = if gold then 'star' else 'spark',
            x = 244 + math.cos(angle) * 112,
            y = 244 + math.sin(angle) * 108,
            vx = math.cos(angle) * speed,
            vy = math.sin(angle) * speed - 25,
            gravity = 100,
            drag = 1.8,
            rot = randRange(self, 0, 6.28),
            vrot = randRange(self, -5.5, 5.5),
            size = randRange(self, 5.5, 10.0),
            age = 0,
            life = randRange(self, 0.42, 0.78),
            r = if gold then 255 else 72,
            g = if gold then 212 else 224,
            b = if gold then 82 else 162,
            additive = false,
        })
    end
end

local function spawnWrongPuffs(self: DragonFxController)
    -- Clean comic empathy droplets outside upper-left head silhouette (never smudged on the forehead!)
    for i = 1, 3 do
        if #self.particles >= 48 then break end
        local angle = -2.55 + i * 0.34
        local speed = randRange(self, 55, 92)
        table.insert(self.particles, {
            kind = 'wince',
            x = 96 + i * 5,
            y = 136 + i * 7,
            vx = math.cos(angle) * speed,
            vy = math.sin(angle) * speed - 18,
            gravity = 160,
            drag = 1.9,
            rot = 0,
            vrot = 0,
            size = randRange(self, 6.0, 8.5),
            age = 0,
            life = randRange(self, 0.48, 0.72),
            r = 126,
            g = 210,
            b = 248,
            additive = false,
        })
    end
end

local function spawnLevelUpVortex(self: DragonFxController)
    if #self.particles >= 42 then return end
    local angle = randRange(self, 0, 6.28318)
    local rad = randRange(self, 128, 168)
    local gold = rand(self) > 0.35
    table.insert(self.particles, {
        kind = 'star',
        x = 246 + math.cos(angle) * rad,
        y = 340 + randRange(self, -40, 30),
        vx = -math.sin(angle) * 42,
        vy = randRange(self, -155, -95),
        gravity = -35,
        drag = 0.8,
        rot = randRange(self, 0, 6.28),
        vrot = randRange(self, -6, 6),
        size = randRange(self, 6.0, 11.5),
        age = 0,
        life = randRange(self, 0.70, 1.15),
        r = if gold then 255 else 82,
        g = if gold then 216 else 224,
        b = if gold then 92 else 162,
        additive = true,
    })
end

local function buildStarPath(cx: number, cy: number, radius: number, rot: number): Path
    local p = Path.new()
    local inner = radius * 0.40
    for i = 0, 7 do
        local a = rot + (i * math.pi / 4.0)
        local r = if i % 2 == 0 then radius else inner
        local px = cx + math.cos(a) * r
        local py = cy + math.sin(a) * r
        if i == 0 then
            p:moveTo(Vector.xy(px, py))
        else
            p:lineTo(Vector.xy(px, py))
        end
    end
    p:close()
    return p
end

local function buildDiamondPath(cx: number, cy: number, radius: number, rot: number): Path
    local p = Path.new()
    for i = 0, 3 do
        local a = rot + (i * math.pi / 2.0)
        local rx = if i % 2 == 0 then radius else radius * 0.62
        local px = cx + math.cos(a) * rx
        local py = cy + math.sin(a) * rx
        if i == 0 then
            p:moveTo(Vector.xy(px, py))
        else
            p:lineTo(Vector.xy(px, py))
        end
    end
    p:close()
    return p
end

local function buildCirclePath(cx: number, cy: number, r: number): Path
    local p = Path.new()
    local k = r * 0.55228475
    p:moveTo(Vector.xy(cx, cy - r))
    p:cubicTo(Vector.xy(cx + k, cy - r), Vector.xy(cx + r, cy - k), Vector.xy(cx + r, cy))
    p:cubicTo(Vector.xy(cx + r, cy + k), Vector.xy(cx + k, cy + r), Vector.xy(cx, cy + r))
    p:cubicTo(Vector.xy(cx - k, cy + r), Vector.xy(cx - r, cy + k), Vector.xy(cx - r, cy))
    p:cubicTo(Vector.xy(cx - r, cy - k), Vector.xy(cx - k, cy - r), Vector.xy(cx, cy - r))
    p:close()
    return p
end

function init(self: DragonFxController, context: Context): boolean
    self.context = context
    local vm = context:viewModel()
    if vm == nil then
        return true
    end

    self.vmStance = vm:getEnum('stance')
    self.vmProp = vm:getEnum('prop')
    self.vmLookX = vm:getNumber('lookX')
    self.vmLookY = vm:getNumber('lookY')
    self.vmTriggerReact = vm:getTrigger('triggerReact')
    self.vmTriggerFanfare = vm:getTrigger('triggerFanfare')
    self.vmTriggerWrong = vm:getTrigger('triggerWrong')
    self.vmAccent = vm:getColor('accentColor')

    if self.vmStance ~= nil then
        self.vmStance:addListener(vm, function()
            local s = if self.vmStance ~= nil then self.vmStance.value else 'idle'
            if s == 'streakFire' then
                for _ = 1, 8 do spawnEmber(self) end
                wake(self)
            elseif s == 'levelUp' then
                spawnFanfareCone(self, false)
                wake(self)
            elseif s == 'celebrate' then
                spawnReactBurst(self)
                wake(self)
            elseif s == 'wrongWince' then
                spawnWrongPuffs(self)
                wake(self)
            end
        end)
    end

    if self.vmTriggerFanfare ~= nil then
        self.vmTriggerFanfare:addListener(vm, function()
            local hasTrumpet = self.vmProp ~= nil and self.vmProp.value == 'trumpet'
            spawnFanfareCone(self, hasTrumpet)
            wake(self)
        end)
    end

    if self.vmTriggerReact ~= nil then
        self.vmTriggerReact:addListener(vm, function()
            spawnReactBurst(self)
            wake(self)
        end)
    end

    if self.vmTriggerWrong ~= nil then
        self.vmTriggerWrong:addListener(vm, function()
            spawnWrongPuffs(self)
            wake(self)
        end)
    end

    -- Seed immediate particles if loaded directly in streakFire / levelUp (e.g. --data screenshot!)
    local initialStance = if self.vmStance ~= nil then self.vmStance.value else 'idle'
    if initialStance == 'streakFire' then
        for _ = 1, 14 do spawnEmber(self) end
    elseif initialStance == 'levelUp' then
        spawnFanfareCone(self, false)
    end

    return true
end

function resize(self: DragonFxController, size: Vector)
    self.size = size
end

function pointerMove(self: DragonFxController, event: PointerEvent)
    local w = if self.size.x > 1 then self.size.x else 500
    local h = if self.size.y > 1 then self.size.y else 500
    self.targetLookX = clamp(((event.position.x / w) - 0.5) * 2.0, -1.0, 1.0)
    self.targetLookY = clamp(((event.position.y / h) - 0.5) * 2.0, -1.0, 1.0)
    self.pointerActive = true
    self.pointerDirty = true
    wake(self)
end

function pointerExit(self: DragonFxController, _event: PointerEvent)
    self.pointerActive = false
    self.targetLookX = 0
    self.targetLookY = 0
    self.pointerDirty = true
    wake(self)
end

function pointerDown(self: DragonFxController, _event: PointerEvent)
    if self.vmTriggerReact ~= nil then
        self.vmTriggerReact:fire()
    end
    spawnReactBurst(self)
    wake(self)
end

function advance(self: DragonFxController, seconds: number): boolean
    local dt = clamp(seconds, 0.0, 0.05)

    -- Smooth pointer gaze into ViewModel lookX / lookY (only while pointer is moving/returning)
    if self.pointerDirty then
        local k = 1.0 - math.exp(-12.0 * dt)
        self.smoothLookX += (self.targetLookX - self.smoothLookX) * k
        self.smoothLookY += (self.targetLookY - self.smoothLookY) * k
        if self.vmLookX ~= nil then self.vmLookX.value = self.smoothLookX end
        if self.vmLookY ~= nil then self.vmLookY.value = self.smoothLookY end
        if math.abs(self.targetLookX - self.smoothLookX) < 0.004
            and math.abs(self.targetLookY - self.smoothLookY) < 0.004 then
            self.smoothLookX = self.targetLookX
            self.smoothLookY = self.targetLookY
            self.pointerDirty = false
        end
    end

    -- Continuous emission ONLY during streakFire (open mouth) or levelUp vortex
    local stance = if self.vmStance ~= nil then self.vmStance.value else 'idle'
    local continuous = (stance == 'streakFire') or (stance == 'levelUp')
    if continuous then
        self.emitAccum += dt
        local rate = if stance == 'streakFire' then 0.032 else 0.055
        while self.emitAccum >= rate do
            self.emitAccum -= rate
            if stance == 'streakFire' then
                spawnEmber(self)
            else
                spawnLevelUpVortex(self)
            end
        end
    else
        self.emitAccum = 0
    end

    -- Step all live particles
    local i = 1
    while i <= #self.particles do
        local pt = self.particles[i]
        pt.age += dt
        if pt.age >= pt.life then
            table.remove(self.particles, i)
        else
            local damp = math.exp(-pt.drag * dt)
            pt.vx *= damp
            pt.vy = pt.vy * damp + pt.gravity * dt
            pt.x += pt.vx * dt
            pt.y += pt.vy * dt
            pt.rot += pt.vrot * dt
            i += 1
        end
    end

    -- True enableSettling sleep when no particles and no active pointer easing
    return continuous or (#self.particles > 0) or self.pointerDirty
end

function draw(self: DragonFxController, renderer: Renderer)
    if #self.particles == 0 then return end

    for _, pt in self.particles do
        local u = clamp(pt.age / pt.life, 0.0, 1.0)
        -- 0 -> 1.25 -> 0 pop-and-dissipate scale curve
        local scale = if u < 0.22
            then (u / 0.22) * 1.25
            else 1.25 * (1.0 - ((u - 0.22) / 0.78))
        local alpha = math.floor(clamp((1.0 - u * u) * 255, 0, 255))
        local r = pt.size * math.max(0.1, scale)

        if alpha > 2 and r > 0.8 then
            if pt.kind == 'ember' then
                -- Feathered additive glow halo + hot crisp core
                self.glowPaint.color = Color.rgba(pt.r, pt.g, pt.b, math.floor(alpha * 0.72))
                self.glowPaint.feather = r * 0.85
                renderer:drawPath(buildCirclePath(pt.x, pt.y, r * 1.25), self.glowPaint)

                self.fillPaint.color = Color.rgba(255, 242, 185, alpha)
                renderer:drawPath(buildCirclePath(pt.x, pt.y, r * 0.55), self.fillPaint)
            elseif pt.kind == 'star' then
                local starPath = buildStarPath(pt.x, pt.y, r, pt.rot)
                if pt.additive then
                    self.glowPaint.color = Color.rgba(pt.r, pt.g, pt.b, math.floor(alpha * 0.55))
                    self.glowPaint.feather = 4.0
                    renderer:drawPath(starPath, self.glowPaint)
                end
                self.fillPaint.color = Color.rgba(pt.r, pt.g, pt.b, alpha)
                renderer:drawPath(starPath, self.fillPaint)

                self.strokePaint.color = Color.rgba(14, 59, 40, math.floor(alpha * 0.75))
                self.strokePaint.thickness = 1.6
                renderer:drawPath(starPath, self.strokePaint)
            elseif pt.kind == 'spark' then
                local dPath = buildDiamondPath(pt.x, pt.y, r * 0.78, pt.rot)
                self.fillPaint.color = Color.rgba(pt.r, pt.g, pt.b, alpha)
                renderer:drawPath(dPath, self.fillPaint)
            else
                -- Crisp comic empathy droplet with dark-emerald outline outside silhouette
                local cPath = buildCirclePath(pt.x, pt.y, r * 0.72)
                self.fillPaint.color = Color.rgba(pt.r, pt.g, pt.b, alpha)
                renderer:drawPath(cPath, self.fillPaint)
                self.strokePaint.color = Color.rgba(14, 59, 40, math.floor(alpha * 0.8))
                self.strokePaint.thickness = 1.6
                renderer:drawPath(cPath, self.strokePaint)
            end
        end
    end
end

return function(_context: Context): Layout<DragonFxController>
    return {
        context = nil,
        size = Vector.xy(500, 500),
        particles = {},
        emitAccum = 0,
        seed = 20261214,
        pointerActive = false,
        targetLookX = 0,
        targetLookY = 0,
        smoothLookX = 0,
        smoothLookY = 0,
        pointerDirty = false,
        vmStance = nil,
        vmProp = nil,
        vmLookX = nil,
        vmLookY = nil,
        vmTriggerReact = nil,
        vmTriggerFanfare = nil,
        vmTriggerWrong = nil,
        vmAccent = nil,
        fillPaint = Paint.with({ style = 'fill', color = Color.rgb(255, 212, 82) }),
        glowPaint = Paint.with({ style = 'fill', blendMode = 'additive', feather = 4, color = Color.rgb(255, 165, 55) }),
        strokePaint = Paint.with({ style = 'stroke', join = 'round', thickness = 1.6, color = Color.rgb(14, 59, 40) }),
        init = init,
        resize = resize,
        advance = advance,
        draw = draw,
        pointerMove = pointerMove,
        pointerExit = pointerExit,
        pointerDown = pointerDown,
    }
end
