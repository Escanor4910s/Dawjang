# scripts/blender/render_dragon_stages.py
# Usage :
#   blender --background --python scripts/blender/render_dragon_stages.py -- \
#     --input assets/3d/base-dragon.glb \
#     --out-models public/models \
#     --out-portraits public/images/mascot
#
# Compatible Blender 3.6 LTS, 4.2 LTS, 4.3+ (EEVEE Next / EEVEE, Draco, WebP).

import argparse
import math
import os
import sys
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

TARGET_HEIGHT = 2.0  # Hauteur normalisée du dragon en mètres Blender

STAGES = [
    {
        "stage": 1,
        "name": "dragon-stage-1",
        "scale": 0.86,
        "slots": [],
        "key_hex": "#FFF5E4",
        "rim_hex": "#34D399",
        "fill_hex": "#10B981",
    },
    {
        "stage": 2,
        "name": "dragon-stage-2",
        "scale": 0.95,
        "slots": ["slot_gem"],
        "key_hex": "#FFF1DC",
        "rim_hex": "#F59E0B",
        "fill_hex": "#E36B42",
    },
    {
        "stage": 3,
        "name": "dragon-stage-3",
        "scale": 1.03,
        "slots": ["slot_gem", "slot_scarf"],
        "key_hex": "#FFF7E0",
        "rim_hex": "#FBBF24",
        "fill_hex": "#D97706",
    },
    {
        "stage": 4,
        "name": "dragon-stage-4",
        "scale": 1.11,
        "slots": ["slot_gem", "slot_scarf", "slot_crown"],
        "key_hex": "#FFECC8",
        "rim_hex": "#FB923C",
        "fill_hex": "#C95230",
    },
    {
        "stage": 5,
        "name": "dragon-stage-5",
        "scale": 1.18,
        "slots": ["slot_gem", "slot_scarf", "slot_crown", "slot_halo"],
        "key_hex": "#FFFBEB",
        "rim_hex": "#FDE047",
        "fill_hex": "#E5A93B",
    },
]

ALL_SLOT_NAMES = ["slot_gem", "slot_scarf", "slot_crown", "slot_halo"]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    parser = argparse.ArgumentParser(
        description="Générateur 5 stades Dragon DawJang (.glb + portraits PNG)"
    )
    parser.add_argument(
        "--input", required=True, help="Chemin du dragon source (.glb/.gltf)"
    )
    parser.add_argument(
        "--out-models", default="public/models", help="Dossier de sortie des .glb"
    )
    parser.add_argument(
        "--out-portraits",
        default="public/images/mascot",
        help="Dossier de sortie des portraits PNG",
    )
    parser.add_argument(
        "--resolution",
        type=int,
        default=1024,
        help="Résolution carrée des portraits PNG",
    )
    parser.add_argument(
        "--pose-frame",
        type=int,
        default=1,
        help="Frame d'animation utilisée pour les portraits",
    )
    parser.add_argument(
        "--yaw-deg",
        type=float,
        default=0.0,
        help="Rotation Z initiale si le modèle ne regarde pas +Y/-Y",
    )
    return parser.parse_args(argv)


def hex_to_linear_rgb(hex_color: str):
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return tuple(pow(c, 2.2) for c in (r, g, b))


def set_bsdf_input(bsdf, candidate_names, value):
    for name in candidate_names:
        inp = bsdf.inputs.get(name)
        if inp is not None:
            inp.default_value = value
            return


def make_pbr_material(
    name,
    hex_color,
    metallic=0.8,
    roughness=0.22,
    emission_hex=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    r, g, b = hex_to_linear_rgb(hex_color)
    set_bsdf_input(bsdf, ["Base Color"], (r, g, b, 1.0))
    set_bsdf_input(bsdf, ["Metallic"], metallic)
    set_bsdf_input(bsdf, ["Roughness"], roughness)
    if emission_hex and emission_strength > 0:
        er, eg, eb = hex_to_linear_rgb(emission_hex)
        set_bsdf_input(bsdf, ["Emission Color", "Emission"], (er, eg, eb, 1.0))
        set_bsdf_input(bsdf, ["Emission Strength"], emission_strength)
    return mat


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def compute_world_bounds(mesh_objects):
    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in mesh_objects:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    return min_v, max_v


def import_and_normalize_dragon(filepath: str, yaw_deg: float):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=filepath)
    imported = [obj for obj in bpy.data.objects if obj not in before]
    if not imported:
        raise RuntimeError(f"Aucun objet importé depuis {filepath}")

    root = bpy.data.objects.new("DragonRoot", None)
    bpy.context.scene.collection.objects.link(root)

    # Raccroche uniquement les objets racines importés sous DragonRoot
    top_level = [obj for obj in imported if obj.parent is None]
    for obj in top_level:
        obj.parent = root

    if abs(yaw_deg) > 1e-4:
        root.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ")

    bpy.context.view_layer.update()

    meshes = [obj for obj in imported if obj.type == "MESH"]
    if not meshes:
        raise RuntimeError("Le .glb ne contient aucun mesh.")

    min_v, max_v = compute_world_bounds(meshes)
    size = max_v - min_v
    height = max(size.z, 1e-4)
    scale_factor = TARGET_HEIGHT / height

    root.scale = (scale_factor, scale_factor, scale_factor)
    bpy.context.view_layer.update()

    # Recentré en X/Y et posé sur Z = 0
    min_v, max_v = compute_world_bounds(meshes)
    center_x = (min_v.x + max_v.x) * 0.5
    center_y = (min_v.y + max_v.y) * 0.5
    root.location = (-center_x, -center_y, -min_v.z)
    bpy.context.view_layer.update()

    min_v, max_v = compute_world_bounds(meshes)
    armature = next((obj for obj in imported if obj.type == "ARMATURE"), None)
    return root, armature, imported, min_v, max_v


def find_bone(armature, keywords):
    if not armature or armature.type != "ARMATURE":
        return None
    for kw in keywords:
        for bone in armature.data.bones:
            if kw in bone.name.lower():
                return bone.name
    return None


def attach_object_preserving_world(obj, root, armature, bone_keywords):
    """Attache un équipement à l'os correspondant s'il existe, sinon au DragonRoot."""
    # Force le calcul de matrix_world pour les objets créés via bpy.data.objects.new (gem/crown)
    bpy.context.view_layer.update()
    world_mat = obj.matrix_world.copy()
    bone_name = find_bone(armature, bone_keywords)
    if armature and bone_name:
        obj.parent = armature
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        bpy.context.view_layer.update()
        pose_bone = armature.pose.bones.get(bone_name)
        if pose_bone:
            bone_tail_mat = (
                armature.matrix_world
                @ pose_bone.matrix
                @ Matrix.Translation((0.0, pose_bone.length, 0.0))
            )
            obj.matrix_parent_inverse = bone_tail_mat.inverted()
    else:
        obj.parent = root
        bpy.context.view_layer.update()
        obj.matrix_parent_inverse = root.matrix_world.inverted()
    obj.matrix_world = world_mat


def create_procedural_gem(min_v, max_v):
    size = max_v - min_v
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=size.z * 0.055)
    # Étire légèrement en losange de poitrail
    for v in bm.verts:
        v.co.z *= 1.35
        v.co.y *= 0.6
    mesh = bpy.data.meshes.new("slot_gem_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("slot_gem", mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Avant du poitrail (convention glTF : face orientée vers -Y dans Blender)
    obj.location = (0.0, min_v.y + size.y * 0.24, min_v.z + size.z * 0.56)
    mat = make_pbr_material(
        "Mat_DragonGem",
        "#34D399",
        metallic=0.15,
        roughness=0.08,
        emission_hex="#10B981",
        emission_strength=2.2,
    )
    obj.data.materials.append(mat)
    return obj


def create_procedural_scarf(min_v, max_v):
    size = max_v - min_v
    bpy.ops.mesh.primitive_torus_add(
        major_radius=size.x * 0.14,
        minor_radius=size.z * 0.032,
        major_segments=32,
        minor_segments=14,
        location=(0.0, min_v.y + size.y * 0.36, min_v.z + size.z * 0.70),
        rotation=(math.radians(14), 0.0, 0.0),
    )
    obj = bpy.context.active_object
    obj.name = "slot_scarf"
    bpy.ops.object.shade_smooth()
    mat = make_pbr_material("Mat_DragonScarf", "#C95230", metallic=0.05, roughness=0.68)
    obj.data.materials.append(mat)
    return obj


def create_procedural_crown(min_v, max_v):
    size = max_v - min_v
    r = size.x * 0.11
    h = size.z * 0.085
    bm = bmesh.new()
    segments = 16
    bottom_ring = []
    top_ring = []
    for i in range(segments):
        a = (i / segments) * math.tau
        peak = h * (1.45 if i % 2 == 0 else 0.72)
        bottom_ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0.0)))
        top_ring.append(
            bm.verts.new((math.cos(a) * r * 1.12, math.sin(a) * r * 1.12, peak))
        )
    for i in range(segments):
        nxt = (i + 1) % segments
        bm.faces.new((bottom_ring[i], bottom_ring[nxt], top_ring[nxt], top_ring[i]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=r * 0.16)

    mesh = bpy.data.meshes.new("slot_crown_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("slot_crown", mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (0.0, min_v.y + size.y * 0.38, max_v.z - size.z * 0.04)
    mat = make_pbr_material(
        "Mat_DragonCrown",
        "#F5BD41",
        metallic=0.92,
        roughness=0.18,
        emission_hex="#F59E0B",
        emission_strength=0.25,
    )
    obj.data.materials.append(mat)
    return obj


def create_procedural_halo(min_v, max_v):
    size = max_v - min_v
    bpy.ops.mesh.primitive_torus_add(
        major_radius=size.x * 0.24,
        minor_radius=size.z * 0.014,
        major_segments=48,
        minor_segments=12,
        location=(0.0, min_v.y + size.y * 0.42, max_v.z + size.z * 0.13),
        rotation=(math.radians(-8), 0.0, 0.0),
    )
    obj = bpy.context.active_object
    obj.name = "slot_halo"
    bpy.ops.object.shade_smooth()
    mat = make_pbr_material(
        "Mat_DragonHalo",
        "#FDE68A",
        metallic=0.85,
        roughness=0.12,
        emission_hex="#FDE047",
        emission_strength=3.5,
    )
    obj.data.materials.append(mat)
    return obj


def ensure_equipment_slots(root, armature, min_v, max_v):
    """Réutilise les meshes slot_* du .glb s'ils existent, sinon crée des reliques PBR propres."""
    slots = {}
    creators = {
        "slot_gem": (
            create_procedural_gem,
            ["chest", "spine2", "spine_02", "torso", "spine"],
        ),
        "slot_scarf": (create_procedural_scarf, ["neck", "spine2", "chest"]),
        "slot_crown": (create_procedural_crown, ["head", "skull", "cranium"]),
        "slot_halo": (create_procedural_halo, ["head", "skull"]),
    }

    for slot_name, (factory, bone_kws) in creators.items():
        existing = bpy.data.objects.get(slot_name)
        if existing:
            slots[slot_name] = existing
        else:
            obj = factory(min_v, max_v)
            attach_object_preserving_world(obj, root, armature, bone_kws)
            slots[slot_name] = obj
    return slots


def setup_studio_render(resolution: int):
    scene = bpy.context.scene

    # Compatibilité Blender 4.2+ (BLENDER_EEVEE_NEXT) & 3.6–4.1 (BLENDER_EEVEE)
    available_engines = {
        item.identifier
        for item in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items
    }
    if "BLENDER_EEVEE_NEXT" in available_engines:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    elif "BLENDER_EEVEE" in available_engines:
        scene.render.engine = "BLENDER_EEVEE"
    else:
        scene.render.engine = "CYCLES"

    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15

    # Color management AgX (Blender 4.x) ou Filmic
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = 0.15

    # Lumière ambiante sombre équilibrée
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.04, 0.06, 0.05, 1.0)
        bg.inputs[1].default_value = 0.7

    # Caméra portrait téléobjectif 55mm (angle 3/4 héroïque, zéro distorsion)
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 55.0
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    # Cible de visée au centre du dragon
    target = bpy.data.objects.new("CamTarget", None)
    target.location = (0.0, 0.0, TARGET_HEIGHT * 0.52)
    scene.collection.objects.link(target)

    cam_obj.location = (1.55, -3.55, TARGET_HEIGHT * 0.62)
    track = cam_obj.constraints.new(type="TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    # 3 lumières studio (Key, Rim, Fill)
    def add_area_light(name, loc, energy, size, hex_c):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = hex_to_linear_rgb(hex_c)
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        lobj.location = loc
        scene.collection.objects.link(lobj)
        lt = lobj.constraints.new(type="TRACK_TO")
        lt.target = target
        lt.track_axis = "TRACK_NEGATIVE_Z"
        lt.up_axis = "UP_Y"
        return ldata

    key_light = add_area_light("KeyLight", (2.6, -2.8, 3.2), 180.0, 2.2, "#FFF5E4")
    rim_light = add_area_light("RimLight", (-2.4, 2.4, 2.5), 240.0, 1.8, "#34D399")
    fill_light = add_area_light("FillLight", (-2.6, -1.8, 1.2), 65.0, 2.8, "#10B981")

    return cam_obj, target, key_light, rim_light, fill_light


def select_hierarchy(root):
    bpy.ops.object.select_all(action="DESELECT")
    stack = [root]
    while stack:
        curr = stack.pop()
        curr.select_set(True)
        stack.extend(curr.children)


def export_compressed_glb(root, out_path: str):
    select_hierarchy(root)
    export_kwargs = dict(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=True,
        export_skins=True,
        export_morph=True,
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=12,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=10,
        export_draco_generic_quantization=10,
    )
    # Compression WebP native dans glTF sur Blender 4.x
    try:
        bpy.ops.export_scene.gltf(
            **export_kwargs, export_image_format="WEBP", export_image_quality=78
        )
    except TypeError:
        bpy.ops.export_scene.gltf(**export_kwargs, export_image_format="AUTO")


def main():
    args = parse_args()
    os.makedirs(args.out_models, exist_ok=True)
    os.makedirs(args.out_portraits, exist_ok=True)

    reset_scene()
    root, armature, imported, min_v, max_v = import_and_normalize_dragon(
        args.input, args.yaw_deg
    )
    slots = ensure_equipment_slots(root, armature, min_v, max_v)
    cam_obj, target, key_light, rim_light, fill_light = setup_studio_render(
        args.resolution
    )

    bpy.context.scene.frame_set(args.pose_frame)
    base_scale = root.scale.copy()
    base_location = root.location.copy()

    print("\n=== Génération des 5 stades DawJang (GLB Draco + Portraits PNG) ===")
    for cfg in STAGES:
        # 1. Applique l'échelle du stade ET remet à l'échelle root.location pour garder les pieds sur Z = 0
        s = cfg["scale"]
        root.scale = (base_scale.x * s, base_scale.y * s, base_scale.z * s)
        root.location = (
            base_location.x * s,
            base_location.y * s,
            base_location.z * s,
        )
        bpy.context.view_layer.update()

        # Recadre légèrement la caméra pour garder le même remplissage (~78 %) du stade 1 au stade 5
        dist_mul = 0.92 + (cfg["stage"] - 1) * 0.065
        cam_obj.location = (
            1.55 * dist_mul,
            -3.55 * dist_mul,
            TARGET_HEIGHT * 0.56 * s,
        )
        target.location = (0.0, 0.0, TARGET_HEIGHT * 0.50 * s)

        # 2. Met à jour l'éclairage 3 points propre au stade
        key_light.color = hex_to_linear_rgb(cfg["key_hex"])
        rim_light.color = hex_to_linear_rgb(cfg["rim_hex"])
        fill_light.color = hex_to_linear_rgb(cfg["fill_hex"])

        # 3. Export GLB : tous les nœuds slot_* restent présents pour que Dragon3DViewport.tsx
        #    puisse les activer/désactiver en temps réel (zéro nœud manquant)
        for slot_name in ALL_SLOT_NAMES:
            obj = slots[slot_name]
            obj.hide_viewport = False
            obj.hide_render = False
        glb_path = os.path.join(args.out_models, f"{cfg['name']}.glb")
        export_compressed_glb(root, glb_path)
        size_kb = os.path.getsize(glb_path) / 1024.0

        # 4. Rendu portrait PNG transparent : n'affiche QUE les équipements débloqués à ce stade
        unlocked = set(cfg["slots"])
        for slot_name in ALL_SLOT_NAMES:
            visible = slot_name in unlocked
            slots[slot_name].hide_render = not visible
            slots[slot_name].hide_viewport = not visible

        png_path = os.path.join(args.out_portraits, f"{cfg['name']}.png")
        bpy.context.scene.render.filepath = png_path
        bpy.ops.render.render(write_still=True)

        status = (
            "OK" if size_kb <= 400 else "TEXTURES LOURDES -> lancer gltf-transform"
        )
        print(
            f"  Stade {cfg['stage']} | GLB: {size_kb:6.1f} Ko ({status}) | PNG: {png_path}"
        )

    print("=== Terminé ===\n")


if __name__ == "__main__":
    main()
