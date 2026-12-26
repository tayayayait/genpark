"""
CiteRay Brand Symbol v5 (Complete 3D Redesign) — "Optical C-Aperture & Ray Prism"
Blender 5.3 (Cycles + Khronos PBR Neutral + OpenImageDenoise)

Completely replaces the old white-box half-circle/triangle mark with an original,
high-craft 3D sculptural brand emblem tailored to CiteRay (Cite + X-Ray):
  1. Sculpted Open C-Aperture Ring (Liquid Mirror Chrome) — bold 278° continuous-curvature
     tubular C-arc with chamfered rounded end-caps, reading unmistakably as "C" + Optical Lens
     even at 36-42px header & favicon sizes.
  2. Deep Obsidian Inner Bevel Sleeve — dark architectural inner ring accent creating crisp
     luxury watch/camera-lens depth against the bright liquid chrome.
  3. Levitating Sapphire Cobalt Optical Core (#0038FF) — glossy deep-cobalt optical lens sphere
     suspended at the center of the C-aperture.
  4. Piercing Vivid Orange Ray Prism (#FF4D00) — sleek 3D capsule/wedge light-ray shooting out
     through the open C-aperture toward upper-right, representing AI citation X-Ray projection.
  5. Canary Gold Signal Spark (#FFD400) — precision micro-sphere perched at the ray apex.

Usage:
  blender --background --python build_brand_logo.py               # Full production PNG + studio + angle + .blend + .glb
  blender --background --python build_brand_logo.py -- --preview  # Fast 50% preview for look-dev
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler


# ---------------------------------------------------------------------------
# CLI & Paths
# ---------------------------------------------------------------------------
ARGV = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
IS_PREVIEW = "--preview" in ARGV

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(SCRIPT_DIR, "output")
PUBLIC_BRAND_DIR = os.path.join(PROJECT_ROOT, "public", "brand")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PUBLIC_BRAND_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(hex_str, alpha=1.0):
    hex_str = hex_str.lstrip("#")
    r = srgb_to_linear(int(hex_str[0:2], 16) / 255.0)
    g = srgb_to_linear(int(hex_str[2:4], 16) / 255.0)
    b = srgb_to_linear(int(hex_str[4:6], 16) / 255.0)
    return (r, g, b, alpha)


def set_input(node, name, value):
    for inp in node.inputs:
        if inp.name == name:
            inp.default_value = value
            return True
    return False


def link_obj(obj):
    col = bpy.context.scene.collection
    if obj.name not in col.objects:
        col.objects.link(obj)
    return obj


def shade_smooth(obj):
    if obj.type != "MESH":
        return
    mesh = obj.data
    n = len(mesh.polygons)
    if n > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * n)
    mesh.update()


def assign_material(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def create_sphere(name, radius, location, segments=64, rings=48):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# Sculpted 3D Geometry Builders
# ---------------------------------------------------------------------------
def create_open_c_aperture_arc(
    name,
    major_r=0.80,
    radial_w=0.195,
    depth_h=0.235,
    start_deg=44.0,
    end_deg=316.0,
    arc_steps=140,
    prof_steps=44,
    cap_steps=12,
    profile_exp=2.25,
):
    """
    Sculpted 3D Open C-Arc with super-elliptical industrial crown cross-section
    and smoothly domed hemispherical-squircle end-caps (zero flat cuts, zero seams!).
    Lies in the XY plane facing +Z.
    """
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    a0 = math.radians(start_deg)
    a1 = math.radians(end_deg)

    # Precompute unit profile in (u=radial outward, v=Z)
    prof_uv = []
    for j in range(prof_steps):
        phi = 2.0 * math.pi * j / prof_steps
        cp, sp = math.cos(phi), math.sin(phi)
        u = radial_w * math.copysign(abs(cp) ** (2.0 / profile_exp), cp)
        v = depth_h * math.copysign(abs(sp) ** (2.0 / profile_exp), sp)
        prof_uv.append((u, v))

    def ring_at_angle(theta, scale_uv=1.0, tang_offset=0.0):
        ct, st = math.cos(theta), math.sin(theta)
        center = Vector((major_r * ct, major_r * st, 0.0))
        rad = Vector((ct, st, 0.0))
        tang = Vector((-st, ct, 0.0))  # CCW tangent
        z_dir = Vector((0.0, 0.0, 1.0))
        ring = []
        for u, v in prof_uv:
            pos = center + tang * tang_offset + rad * (u * scale_uv) + z_dir * (v * scale_uv)
            ring.append(bm.verts.new(pos))
        return ring

    all_rings = []
    cap_depth = min(radial_w, depth_h) * 0.92

    # Start cap pole (at a0, extending -tangent)
    c_start = Vector((major_r * math.cos(a0), major_r * math.sin(a0), 0.0))
    t_start = Vector((-math.sin(a0), math.cos(a0), 0.0))
    v_start_pole = bm.verts.new(c_start - t_start * cap_depth)

    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)  # 0 -> pi/2
        sc = math.sin(ang)
        off = -cap_depth * math.cos(ang)
        all_rings.append(ring_at_angle(a0, scale_uv=sc, tang_offset=off))

    # Main arc body
    for i in range(arc_steps + 1):
        theta = a0 + (a1 - a0) * (i / arc_steps)
        all_rings.append(ring_at_angle(theta, scale_uv=1.0, tang_offset=0.0))

    # End cap rings (at a1, extending +tangent)
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        sc = math.cos(ang)
        off = cap_depth * math.sin(ang)
        all_rings.append(ring_at_angle(a1, scale_uv=sc, tang_offset=off))

    c_end = Vector((major_r * math.cos(a1), major_r * math.sin(a1), 0.0))
    t_end = Vector((-math.sin(a1), math.cos(a1), 0.0))
    v_end_pole = bm.verts.new(c_end + t_end * cap_depth)

    # Stitch start pole
    r_first = all_rings[0]
    for j in range(prof_steps):
        j1 = (j + 1) % prof_steps
        bm.faces.new((v_start_pole, r_first[j1], r_first[j]))

    # Stitch body & cap rings
    for idx in range(len(all_rings) - 1):
        r0, r1 = all_rings[idx], all_rings[idx + 1]
        for j in range(prof_steps):
            j1 = (j + 1) % prof_steps
            bm.faces.new((r0[j], r0[j1], r1[j1], r1[j]))

    # Stitch end pole
    r_last = all_rings[-1]
    for j in range(prof_steps):
        j1 = (j + 1) % prof_steps
        bm.faces.new((r_last[j], r_last[j1], v_end_pole))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def create_tapered_ray_beam(
    name,
    p_start,
    p_end,
    r_start=0.145,
    r_end=0.095,
    seg_len=32,
    seg_ring=40,
    cap_steps=10,
):
    """
    Sculpted 3D tapered optical Ray capsule shooting from the core out through
    the C-aperture opening. Smooth hemispherical caps at both ends, zero sharp seams.
    """
    p0 = Vector(p_start)
    p1 = Vector(p_end)
    axis = (p1 - p0).normalized()
    length = (p1 - p0).length

    # Orthonormal basis around axis
    up = Vector((0.0, 0.0, 1.0)) if abs(axis.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    n = up.cross(axis).normalized()
    b = axis.cross(n).normalized()

    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    all_rings = []

    def make_ring(center, rx, ry):
        ring = []
        for j in range(seg_ring):
            phi = 2.0 * math.pi * j / seg_ring
            pos = center + n * (rx * math.cos(phi)) + b * (ry * math.sin(phi))
            ring.append(bm.verts.new(pos))
        return ring

    # Start dome cap
    v_start = bm.verts.new(p0 - axis * r_start)
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        rc = r_start * math.sin(ang)
        off = -r_start * math.cos(ang)
        all_rings.append(make_ring(p0 + axis * off, rc, rc * 1.08))

    # Tapered ray body
    for i in range(seg_len + 1):
        t = i / seg_len
        pt = p0.lerp(p1, t)
        # Smooth ease taper
        r_curr = r_start + (r_end - r_start) * (t ** 0.85)
        all_rings.append(make_ring(pt, r_curr, r_curr * 1.08))

    # End dome cap
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        rc = r_end * math.cos(ang)
        off = r_end * math.sin(ang)
        all_rings.append(make_ring(p1 + axis * off, rc, rc * 1.08))
    v_end = bm.verts.new(p1 + axis * r_end)

    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((v_start, all_rings[0][j1], all_rings[0][j]))
    for idx in range(len(all_rings) - 1):
        r0, r1 = all_rings[idx], all_rings[idx + 1]
        for j in range(seg_ring):
            j1 = (j + 1) % seg_ring
            bm.faces.new((r0[j], r0[j1], r1[j1], r1[j]))
    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((all_rings[-1][j], all_rings[-1][j1], v_end))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# Physically-Based Studio Materials (Calibrated for Khronos PBR Neutral)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    # 1. Liquid Mirror Chrome (Primary C-Aperture Sculpture)
    m_chrome = bpy.data.materials.new("MAT-liquid_chrome")
    m_chrome.use_nodes = True
    b = m_chrome.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.91, 0.93, 0.97, 1.0))
    set_input(b, "Metallic", 1.0)
    set_input(b, "Roughness", 0.032)
    set_input(b, "Coat Weight", 0.25)
    set_input(b, "Coat Roughness", 0.012)
    mats["chrome"] = m_chrome

    # 2. Dark Titanium / Obsidian Inner Accent Rail (Adds luxury industrial contrast)
    m_dark = bpy.data.materials.new("MAT-obsidian_titanium")
    m_dark.use_nodes = True
    b = m_dark.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.04, 0.055, 0.10, 1.0))
    set_input(b, "Metallic", 1.0)
    set_input(b, "Roughness", 0.14)
    set_input(b, "Coat Weight", 0.45)
    set_input(b, "Coat Roughness", 0.03)
    mats["obsidian"] = m_dark

    # 3. Deep Electric Cobalt Optical Core (#0038FF)
    m_blue = bpy.data.materials.new("MAT-cobalt_optical_core")
    m_blue.use_nodes = True
    b = m_blue.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.0006, 0.018, 0.56, 1.0))
    set_input(b, "Metallic", 0.0)
    set_input(b, "Roughness", 0.11)
    set_input(b, "IOR", 1.52)
    set_input(b, "Specular IOR Level", 0.48)
    set_input(b, "Coat Weight", 0.85)
    set_input(b, "Coat Roughness", 0.016)
    set_input(b, "Coat IOR", 1.56)
    mats["cobalt"] = m_blue

    # 4. Vivid Orange Ray Prism (#FF4D00)
    m_orange = bpy.data.materials.new("MAT-vivid_orange_ray")
    m_orange.use_nodes = True
    b = m_orange.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.72, 0.052, 0.0002, 1.0))
    set_input(b, "Metallic", 0.0)
    set_input(b, "Roughness", 0.12)
    set_input(b, "IOR", 1.50)
    set_input(b, "Specular IOR Level", 0.46)
    set_input(b, "Coat Weight", 0.72)
    set_input(b, "Coat Roughness", 0.018)
    set_input(b, "Coat IOR", 1.55)
    mats["orange"] = m_orange

    # 5. Canary Gold Signal Spark (#FFD400)
    m_yellow = bpy.data.materials.new("MAT-canary_gold_spark")
    m_yellow.use_nodes = True
    b = m_yellow.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.92, 0.58, 0.0002, 1.0))
    set_input(b, "Metallic", 0.0)
    set_input(b, "Roughness", 0.09)
    set_input(b, "IOR", 1.50)
    set_input(b, "Specular IOR Level", 0.45)
    set_input(b, "Coat Weight", 0.82)
    set_input(b, "Coat Roughness", 0.015)
    set_input(b, "Coat IOR", 1.56)
    mats["yellow"] = m_yellow

    return mats


# ---------------------------------------------------------------------------
# High-Contrast Liquid-Chrome Studio World & Lighting
# ---------------------------------------------------------------------------
def build_studio_world():
    world = bpy.data.worlds.new("WORLD-CRayChromeStudio")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputWorld")
    bg = nodes.new("ShaderNodeBackground")

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (0.0, 0.0, math.radians(-35.0))
    sep = nodes.new("ShaderNodeSeparateXYZ")
    map_r = nodes.new("ShaderNodeMapRange")
    map_r.inputs["From Min"].default_value = -1.0
    map_r.inputs["From Max"].default_value = 1.0
    map_r.inputs["To Min"].default_value = 0.0
    map_r.inputs["To Max"].default_value = 1.0

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "B_SPLINE"
    elems = ramp.color_ramp.elements
    elems[0].position = 0.08
    elems[0].color = (0.94, 0.96, 1.00, 1.0)     # Bright silver studio key side
    elems[1].position = 0.34
    elems[1].color = (0.010, 0.014, 0.024, 1.0)  # Deep obsidian dark contrast band
    e2 = ramp.color_ramp.elements.new(0.56)
    e2.color = (0.004, 0.055, 1.00, 1.0)         # Electric Cobalt signature sweep
    e3 = ramp.color_ramp.elements.new(0.78)
    e3.color = (0.88, 0.92, 0.99, 1.0)           # Crisp silver bounce
    e4 = ramp.color_ramp.elements.new(0.95)
    e4.color = (0.05, 0.07, 0.13, 1.0)           # Deep graphite edge

    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], sep.inputs["Vector"])
    links.new(sep.outputs["X"], map_r.inputs["Value"])
    links.new(map_r.outputs["Result"], ramp.inputs["Fac"])

    lp = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.30, 0.31, 0.33, 1.0)
    links.new(lp.outputs["Is Glossy Ray"], mix.inputs["Factor"])
    links.new(ramp.outputs["Color"], mix.inputs["B"])

    links.new(mix.outputs["Result"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.80
    links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_area_light(name, location, target, energy, sx, sy, color=(1.0, 1.0, 1.0), spread=math.pi):
    ldata = bpy.data.lights.new(name=name, type="AREA")
    ldata.energy = energy
    ldata.shape = "RECTANGLE"
    ldata.size = sx
    ldata.size_y = sy
    ldata.color = color
    if hasattr(ldata, "spread"):
        ldata.spread = spread
    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    link_obj(lobj)
    lobj.location = Vector(location)
    lobj.rotation_euler = (Vector(target) - lobj.location).to_track_quat("-Z", "Y").to_euler()
    lobj.visible_camera = False
    return lobj


def add_reflection_card(name, location, target, sx, sy, color, emission_strength=0.0):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=location)
    card = bpy.context.active_object
    card.name = name
    card.scale = (sx, sy, 1.0)
    card.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()

    mat = bpy.data.materials.new("MAT-" + name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    if emission_strength > 0.0:
        em = nodes.new("ShaderNodeEmission")
        em.inputs["Color"].default_value = (*color, 1.0)
        em.inputs["Strength"].default_value = emission_strength
        links.new(em.outputs["Emission"], out.inputs["Surface"])
    else:
        diff = nodes.new("ShaderNodeBsdfDiffuse")
        diff.inputs["Color"].default_value = (*color, 1.0)
        links.new(diff.outputs["BSDF"], out.inputs["Surface"])
    assign_material(card, mat)

    card.visible_camera = False
    card.visible_shadow = False
    card.visible_diffuse = False
    card.visible_transmission = False
    card.visible_glossy = True
    return card


def setup_logo_lighting(target=(0.0, 0.0, 0.05)):
    # Key softbox (upper-left) — crisp gem specular on cobalt lens, orange ray, and chrome curve
    add_area_light("LGT-KeySoftbox", (-2.5, 2.4, 3.9), target, 90.0, 1.5, 0.95, (1.0, 0.995, 0.985), math.radians(95))
    # Overhead neutral fill
    add_area_light("LGT-NeutralFill", (0.6, 0.5, 4.8), target, 55.0, 4.2, 4.2, (0.99, 0.995, 1.0))
    # Rim highlight strip along upper-right
    add_area_light("LGT-RimStrip", (2.4, 2.5, 2.6), target, 46.0, 2.0, 0.35, (1.0, 1.0, 1.0), math.radians(75))

    # Grazing Electric Cobalt Reflection Cards (sculpts vivid #0038FF reflections on liquid chrome C-arc!)
    add_reflection_card("CARD-CobaltBottom", (-0.1, -3.4, 1.25), (-0.1, -0.8, 0.05), 3.4, 1.8, (0.002, 0.055, 1.0), 9.5)
    add_reflection_card("CARD-CobaltTop", (-0.3, 3.5, 1.35), (-0.2, 0.8, 0.05), 3.0, 1.6, (0.002, 0.060, 1.0), 8.0)

    # High-contrast Obsidian Negative Fill Flags
    add_reflection_card("CARD-NegLeft", (-3.2, -1.6, 1.6), (-0.8, -0.3, 0.05), 2.8, 3.0, (0.001, 0.001, 0.002), 0.0)
    add_reflection_card("CARD-NegRight", (2.2, 2.6, 1.4), (0.4, 0.5, 0.05), 2.2, 2.2, (0.001, 0.001, 0.002), 0.0)

    # Crisp Mirror-White Silver Sweep Cards
    add_reflection_card("CARD-SilverUL", (-3.0, 1.6, 1.9), (-0.8, 0.4, 0.05), 2.2, 3.2, (1.0, 1.0, 1.0), 6.0)
    add_reflection_card("CARD-SilverLR", (2.6, -2.2, 1.7), (0.6, -0.5, 0.05), 2.4, 2.2, (0.95, 0.98, 1.0), 5.5)


def add_camera(name, location, target, lens=85.0):
    cdata = bpy.data.cameras.new(name)
    cdata.lens = lens
    cdata.sensor_width = 36.0
    cobj = bpy.data.objects.new(name, cdata)
    link_obj(cobj)
    cobj.location = Vector(location)
    cobj.rotation_euler = (Vector(target) - cobj.location).to_track_quat("-Z", "Y").to_euler()
    return cobj


def configure_cycles(scene, samples=96, res_x=1024, res_y=1024, transparent=True):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.015
    scene.cycles.adaptive_min_samples = 24
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 5
    scene.cycles.transmission_bounces = 4

    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 50 if IS_PREVIEW else 100
    scene.render.film_transparent = transparent
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.08
    scene.view_settings.gamma = 1.0


# ---------------------------------------------------------------------------
# Main Assembly — New CiteRay "Optical C-Aperture & Ray Prism" Symbol
# ---------------------------------------------------------------------------
def build_brand_logo():
    clear_scene()
    scene = bpy.context.scene
    mats = build_materials()
    build_studio_world()

    root = bpy.data.objects.new("ROOT-CiteRayCRaySymbol", None)
    link_obj(root)

    # 1. Outer Sculpted Liquid-Chrome Open C-Aperture Ring (bold, unmistakable "C" silhouette!)
    c_arc = create_open_c_aperture_arc(
        "GEO-chrome_c_aperture",
        major_r=0.78,
        radial_w=0.205,
        depth_h=0.245,
        start_deg=42.0,
        end_deg=318.0,
        arc_steps=148,
        prof_steps=48,
        cap_steps=12,
        profile_exp=2.20,
    )
    assign_material(c_arc, mats["chrome"])
    c_arc.parent = root

    # 2. Inner Deep Obsidian Titanium Precision Accent Arc (subtle stepped inner lens barrel)
    inner_rail = create_open_c_aperture_arc(
        "GEO-obsidian_inner_barrel",
        major_r=0.585,
        radial_w=0.052,
        depth_h=0.145,
        start_deg=50.0,
        end_deg=310.0,
        arc_steps=120,
        prof_steps=28,
        cap_steps=8,
        profile_exp=2.1,
    )
    inner_rail.location = Vector((0.0, 0.0, -0.03))
    assign_material(inner_rail, mats["obsidian"])
    inner_rail.parent = root

    # 3. Levitating Sapphire Cobalt Optical Core Sphere (center of C-aperture)
    core = create_sphere("GEO-cobalt_optical_core", radius=0.335, location=(-0.06, 0.0, 0.04))
    core.scale = (1.0, 1.0, 0.88)
    assign_material(core, mats["cobalt"])
    core.parent = root

    # 4. Floating Vivid Orange 3D Optical Ray Beam — clean air-gap from cobalt core,
    #    sleek high-tech light-ray capsule projecting dynamically out of the open C-aperture!
    ray_beam = create_tapered_ray_beam(
        "GEO-orange_xray_beam",
        p_start=(0.44, 0.00, 0.12),
        p_end=(0.98, 0.00, 0.16),
        r_start=0.118,
        r_end=0.145,
    )
    assign_material(ray_beam, mats["orange"])
    ray_beam.parent = root

    # 5. Canary Gold Signal Spark Orb (clean breathing room above the open C-mouth)
    spark = create_sphere("GEO-canary_signal_spark", radius=0.135, location=(0.88, 0.56, 0.22))
    assign_material(spark, mats["yellow"])
    spark.parent = root

    # Subtle 3D hero tilt (keeps upright C-silhouette 100% legible while displaying rich 3D depth)
    root.rotation_euler = Euler((math.radians(-11.0), math.radians(13.0), 0.0), "XYZ")

    setup_logo_lighting(target=(0.0, 0.0, 0.05))

    # Seamless Studio Backdrop (for studio presentation & 3/4 angle shots)
    bpy.ops.mesh.primitive_plane_add(size=18.0, location=(0.0, 0.0, -0.55))
    backdrop = bpy.context.active_object
    backdrop.name = "ENV-studio_backdrop"
    m_bg = bpy.data.materials.new("MAT-studio_backdrop")
    m_bg.use_nodes = True
    b_bsdf = m_bg.node_tree.nodes["Principled BSDF"]
    set_input(b_bsdf, "Base Color", hex_to_linear("#F6F5F0"))
    set_input(b_bsdf, "Roughness", 0.65)
    set_input(b_bsdf, "Specular IOR Level", 0.14)
    assign_material(backdrop, m_bg)

    # Cameras (strictly upright 0-deg Z-roll)
    cam_icon = add_camera("CAM-IconTight", location=(0.05, 0.0, 5.45), target=(0.05, 0.0, 0.05), lens=85.0)
    cam_icon.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    cam_studio = add_camera("CAM-StudioFront", location=(0.05, 0.0, 6.25), target=(0.05, 0.0, 0.05), lens=85.0)
    cam_studio.rotation_euler = Euler((0.0, 0.0, 0.0), "XYZ")

    samples = 36 if IS_PREVIEW else 96

    if not IS_PREVIEW:
        blend_path = os.path.join(OUT_DIR, "citeray_brand_logo.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        print(f"SAVED_BLEND: {blend_path}")

        bpy.ops.object.select_all(action="DESELECT")
        for obj in bpy.data.objects:
            if obj.name.startswith("GEO-") or obj.name.startswith("ROOT-"):
                obj.select_set(True)
        glb_path = os.path.join(PUBLIC_BRAND_DIR, "citeray-logo-3d.glb")
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_materials="EXPORT",
            export_yup=True,
            export_normals=True,
            export_cameras=False,
            export_lights=False,
        )
        print(f"EXPORTED_GLB: {glb_path} ({os.path.getsize(glb_path) / 1024:.1f} KB)")

    # Render 1: Transparent RGBA UI Icon (tight framing for header + favicon)
    backdrop.hide_render = True
    scene.camera = cam_icon
    configure_cycles(scene, samples=samples, res_x=1024, res_y=1024, transparent=True)
    icon_png = os.path.join(OUT_DIR if IS_PREVIEW else PUBLIC_BRAND_DIR, "preview_cray_icon.png" if IS_PREVIEW else "citeray-logo-3d.png")
    scene.render.filepath = icon_png
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED_ICON: {icon_png}")

    # Render 2: Studio Presentation Shot
    backdrop.hide_render = False
    backdrop.location.z = -0.55
    scene.camera = cam_studio
    configure_cycles(scene, samples=samples, res_x=1200, res_y=1200, transparent=False)
    studio_png = os.path.join(OUT_DIR, "preview_cray_studio.png" if IS_PREVIEW else "citeray_brand_logo_studio.png")
    scene.render.filepath = studio_png
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED_STUDIO: {studio_png}")

    # Render 3: Dramatic 3/4 Oblique Angle Detail Shot
    if not IS_PREVIEW:
        backdrop.location.z = -1.10
        root.rotation_euler = Euler((math.radians(-24.0), math.radians(28.0), math.radians(-4.0)), "XYZ")
        scene.camera = cam_studio
        configure_cycles(scene, samples=samples, res_x=1200, res_y=1200, transparent=False)
        angle_png = os.path.join(OUT_DIR, "citeray_brand_logo_angle.png")
        scene.render.filepath = angle_png
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED_ANGLE: {angle_png}")
        # Restore upright hero pose and save final .blend
        backdrop.location.z = -0.55
        root.rotation_euler = Euler((math.radians(-11.0), math.radians(13.0), 0.0), "XYZ")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "citeray_brand_logo.blend"))


if __name__ == "__main__":
    build_brand_logo()
