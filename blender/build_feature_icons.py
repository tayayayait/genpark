"""
CiteRay 3D Feature Icons Batch Generator (Blender 5.3 Cycles + Khronos PBR Neutral)
Generates cohesive, high-craft studio 3D icons matching the main brand logo & hero showcase:
  1. public/brand/icon-xray-lens-3d.png     (Feature 01: Liquid Chrome Torus + </> + Yellow/Chrome Orbs)
  2. public/brand/icon-map-pin-3d.png       (Feature 02: Vivid Orange 3D Pin + Chrome Orbit Ring + Cobalt Core + Yellow Orb)
  3. public/brand/icon-vs-duel-3d.png       (Feature 03: Tilted Chrome Frame + Cobalt vs Orange Play Prisms + Yellow Core)
  4. public/brand/icon-share-card-3d.png    (Share Modal: Tilted Double-Chrome Portrait Frame + Orange Play + Chrome Orb)
  5. public/brand/icon-search-empty-3d.png  (Empty/Error State: Chrome Magnifier + Vivid Orange X + Yellow Orb)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler


SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
PUBLIC_BRAND_DIR = os.path.join(PROJECT_ROOT, "public", "brand")
os.makedirs(PUBLIC_BRAND_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Core Helpers
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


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


def create_sphere(name, radius, location, segments=48, rings=36):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# Shared Studio Materials (Calibrated for Khronos PBR Neutral)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    def make_enamel(name, color, rough=0.13, coat=0.72, coat_rough=0.018):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        set_input(b, "Base Color", (*color, 1.0))
        set_input(b, "Metallic", 0.0)
        set_input(b, "Roughness", rough)
        set_input(b, "IOR", 1.50)
        set_input(b, "Specular IOR Level", 0.45)
        set_input(b, "Coat Weight", coat)
        set_input(b, "Coat Roughness", coat_rough)
        set_input(b, "Coat IOR", 1.55)
        return m

    # Liquid Mirror Chrome
    m_chrome = bpy.data.materials.new("MAT-liquid_chrome")
    m_chrome.use_nodes = True
    b = m_chrome.node_tree.nodes["Principled BSDF"]
    set_input(b, "Base Color", (0.90, 0.93, 0.97, 1.0))
    set_input(b, "Metallic", 1.0)
    set_input(b, "Roughness", 0.032)
    set_input(b, "Coat Weight", 0.22)
    set_input(b, "Coat Roughness", 0.012)
    mats["chrome"] = m_chrome

    mats["blue"] = make_enamel("MAT-cobalt_blue", (0.0006, 0.020, 0.58))
    mats["blue_light"] = make_enamel("MAT-electric_blue", (0.004, 0.052, 0.68))
    mats["orange"] = make_enamel("MAT-vivid_orange", (0.68, 0.048, 0.0002))
    mats["coral"] = make_enamel("MAT-coral_orange", (0.80, 0.095, 0.004))
    mats["yellow"] = make_enamel("MAT-canary_yellow", (0.90, 0.56, 0.0002), rough=0.10, coat=0.78)
    mats["white"] = make_enamel("MAT-porcelain_white", (0.91, 0.905, 0.885), rough=0.34, coat=0.22, coat_rough=0.10)
    return mats


# ---------------------------------------------------------------------------
# Shared Studio World, Lighting, Camera & Cycles Setup
# ---------------------------------------------------------------------------
def build_studio_world():
    world = bpy.data.worlds.new("WORLD-IconChrome")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputWorld")
    bg = nodes.new("ShaderNodeBackground")

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (math.radians(22.0), 0.0, math.radians(-30.0))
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
    elems[0].color = (0.004, 0.055, 1.00, 1.0)
    elems[1].position = 0.30
    elems[1].color = (0.010, 0.014, 0.025, 1.0)
    e2 = ramp.color_ramp.elements.new(0.55)
    e2.color = (0.94, 0.96, 1.00, 1.0)
    e3 = ramp.color_ramp.elements.new(0.76)
    e3.color = (0.012, 0.018, 0.032, 1.0)
    e4 = ramp.color_ramp.elements.new(0.92)
    e4.color = (0.008, 0.075, 1.00, 1.0)

    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], sep.inputs["Vector"])
    links.new(sep.outputs["Z"], map_r.inputs["Value"])
    links.new(map_r.outputs["Result"], ramp.inputs["Fac"])

    lp = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.28, 0.29, 0.31, 1.0)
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


def setup_icon_studio(target=(0.0, 0.0, 1.15)):
    build_studio_world()
    # Overhead-left key softbox
    add_area_light("LGT-Key", (-3.0, -4.0, 5.2), target, 170.0, 3.0, 2.0, (1.0, 0.995, 0.985), math.radians(100))
    # Neutral fill
    add_area_light("LGT-Fill", (2.8, -3.8, 4.4), target, 80.0, 3.6, 2.6, (0.98, 0.99, 1.0))
    # Back top rim
    add_area_light("LGT-Rim", (0.0, 2.8, 4.8), target, 120.0, 5.0, 0.8, (1.0, 1.0, 1.0))

    # Glossy-only signature cobalt + obsidian + silver cards
    add_reflection_card("CARD-CobaltBot", (-0.6, -3.6, 0.05), target, 3.4, 1.8, (0.002, 0.055, 1.0), 9.5)
    add_reflection_card("CARD-CobaltRight", (3.8, -2.0, 1.1), target, 2.2, 3.2, (0.002, 0.055, 1.0), 9.5)
    add_reflection_card("CARD-NegLeft", (-3.2, -2.5, 2.4), target, 2.4, 2.2, (0.001, 0.001, 0.002), 0.0)
    add_reflection_card("CARD-NegRight", (1.8, -2.6, 2.8), target, 2.0, 1.8, (0.001, 0.001, 0.002), 0.0)
    add_reflection_card("CARD-SilverLeft", (-3.8, -2.2, 0.9), target, 2.0, 2.8, (1.0, 1.0, 1.0), 5.5)

    # Cycles Shadow Catcher floor
    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "ENV-shadow_catcher"
    floor.is_shadow_catcher = True


def render_icon(filepath, cam_loc=(0.0, -7.8, 1.38), target=(0.0, 0.0, 1.12), lens=76.0, res=512, samples=64):
    scene = bpy.context.scene
    cdata = bpy.data.cameras.new("CAM-Icon")
    cdata.lens = lens
    cdata.sensor_width = 36.0
    cobj = bpy.data.objects.new("CAM-Icon", cdata)
    link_obj(cobj)
    cobj.location = Vector(cam_loc)
    cobj.rotation_euler = (Vector(target) - cobj.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cobj

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.016
    scene.cycles.adaptive_min_samples = 20
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 5
    scene.cycles.transmission_bounces = 4

    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.10
    scene.view_settings.gamma = 1.0

    scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED_ICON: {filepath}")


# ---------------------------------------------------------------------------
# Reusable Precision 3D Geometry Primitives
# ---------------------------------------------------------------------------
def sweep_closed_xz(name, path_pts_2d, profile_uv):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    n_path = len(path_pts_2d)
    n_prof = len(profile_uv)
    rings = []
    for i in range(n_path):
        x0, z0 = path_pts_2d[(i - 1) % n_path]
        xc, zc = path_pts_2d[i]
        x1, z1 = path_pts_2d[(i + 1) % n_path]
        p_curr = Vector((xc, 0.0, zc))
        tang = Vector((x1 - x0, 0.0, z1 - z0)).normalized()
        norm = Vector((tang.z, 0.0, -tang.x)).normalized()
        ring = [bm.verts.new(p_curr + norm * u + Vector((0.0, v, 0.0))) for u, v in profile_uv]
        rings.append(ring)
    for i in range(n_path):
        r0, r1 = rings[i], rings[(i + 1) % n_path]
        for j in range(n_prof):
            j1 = (j + 1) % n_prof
            bm.faces.new((r0[j], r1[j], r1[j1], r0[j1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def rounded_rect_pts(w, h, r, arc_steps=16, seg_steps=8):
    hw = w * 0.5 - r
    hh = h * 0.5 - r
    corners = [
        (hw, hh, 0.0, math.pi * 0.5),
        (-hw, hh, math.pi * 0.5, math.pi),
        (-hw, -hh, math.pi, math.pi * 1.5),
        (hw, -hh, math.pi * 1.5, math.pi * 2.0),
    ]
    pts = []
    for idx, (cx, cz, a0, a1) in enumerate(corners):
        for k in range(arc_steps):
            a = a0 + (a1 - a0) * (k / arc_steps)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
        nx, nz, na0, _ = corners[(idx + 1) % 4]
        p0 = Vector((cx + r * math.cos(a1), cz + r * math.sin(a1)))
        p1 = Vector((nx + r * math.cos(na0), nz + r * math.sin(na0)))
        for k in range(1, seg_steps):
            p = p0.lerp(p1, k / seg_steps)
            pts.append((p.x, p.y))
    return pts


def create_tube(name, points, radius=0.16, cap_steps=8, seg_ring=28):
    smooth_pts = []
    if len(points) == 3:
        p0, p1, p2 = [Vector(p) for p in points]
        fd = 0.20
        q0 = p1 + (p0 - p1).normalized() * fd
        q1 = p1 + (p2 - p1).normalized() * fd
        for k in range(8):
            smooth_pts.append(p0.lerp(q0, k / 8.0))
        for k in range(13):
            t = k / 12.0
            smooth_pts.append((1 - t) ** 2 * q0 + 2 * (1 - t) * t * p1 + t ** 2 * q1)
        for k in range(1, 9):
            smooth_pts.append(q1.lerp(p2, k / 8.0))
    else:
        p0, p1 = Vector(points[0]), Vector(points[1])
        for k in range(19):
            smooth_pts.append(p0.lerp(p1, k / 18.0))

    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    def frame_at(idx):
        if idx == 0:
            t = (smooth_pts[1] - smooth_pts[0]).normalized()
        elif idx == len(smooth_pts) - 1:
            t = (smooth_pts[-1] - smooth_pts[-2]).normalized()
        else:
            t = (smooth_pts[idx + 1] - smooth_pts[idx - 1]).normalized()
        b = Vector((0.0, 1.0, 0.0))
        n = b.cross(t).normalized()
        b = t.cross(n).normalized()
        return t, n, b

    all_rings = []
    t0, n0, b0 = frame_at(0)
    ps = smooth_pts[0]
    vs = bm.verts.new(ps - t0 * radius)
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        rc, zc = radius * math.sin(ang), -radius * math.cos(ang)
        all_rings.append([
            bm.verts.new(ps + t0 * zc + (n0 * math.cos(2 * math.pi * j / seg_ring) + b0 * math.sin(2 * math.pi * j / seg_ring)) * rc)
            for j in range(seg_ring)
        ])
    for idx, pt in enumerate(smooth_pts):
        t, n, b = frame_at(idx)
        all_rings.append([
            bm.verts.new(pt + (n * math.cos(2 * math.pi * j / seg_ring) + b * math.sin(2 * math.pi * j / seg_ring)) * radius)
            for j in range(seg_ring)
        ])
    te, ne, be = frame_at(len(smooth_pts) - 1)
    pe = smooth_pts[-1]
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        rc, zc = radius * math.cos(ang), radius * math.sin(ang)
        all_rings.append([
            bm.verts.new(pe + te * zc + (ne * math.cos(2 * math.pi * j / seg_ring) + be * math.sin(2 * math.pi * j / seg_ring)) * rc)
            for j in range(seg_ring)
        ])
    ve = bm.verts.new(pe + te * radius)

    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((vs, all_rings[0][j1], all_rings[0][j]))
    for r_idx in range(len(all_rings) - 1):
        r0, r1 = all_rings[r_idx], all_rings[r_idx + 1]
        for j in range(seg_ring):
            j1 = (j + 1) % seg_ring
            bm.faces.new((r0[j], r0[j1], r1[j1], r1[j]))
    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((all_rings[-1][j], all_rings[-1][j1], ve))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def create_beveled_play(name, inner_verts, corner_r=0.14, depth=0.30, bevel_r=0.075):
    pts = []
    n = len(inner_verts)
    for i in range(n):
        p_prev = Vector(inner_verts[(i - 1) % n])
        p_curr = Vector(inner_verts[i])
        p_next = Vector(inner_verts[(i + 1) % n])
        e_in = (p_curr - p_prev).normalized()
        e_out = (p_next - p_curr).normalized()
        n_in = Vector((e_in.y, -e_in.x))
        n_out = Vector((e_out.y, -e_out.x))
        a0, a1 = math.atan2(n_in.y, n_in.x), math.atan2(n_out.y, n_out.x)
        da = a1 - a0
        while da < 0:
            da += 2 * math.pi
        if da > math.pi:
            da -= 2 * math.pi
        for k in range(14):
            a = a0 + da * (k / 14.0)
            pts.append((p_curr.x + corner_r * math.cos(a), p_curr.y + corner_r * math.sin(a)))
        p0 = Vector((p_curr.x + corner_r * math.cos(a1), p_curr.y + corner_r * math.sin(a1)))
        p1 = Vector((p_next.x + corner_r * math.cos(a1), p_next.y + corner_r * math.sin(a1)))
        for k in range(1, 8):
            p = p0.lerp(p1, k / 8.0)
            pts.append((p.x, p.y))

    m = len(pts)
    in_n = []
    for i in range(m):
        tang = (Vector(pts[(i + 1) % m]) - Vector(pts[(i - 1) % m])).normalized()
        in_n.append(Vector((-tang.y, tang.x)))

    hy = depth * 0.5
    buf = min(0.008, bevel_r * 0.14)
    stations = [(bevel_r + buf, hy)]
    for k in range(9):
        ang = (math.pi * 0.5) * (1.0 - k / 8.0)
        stations.append((bevel_r * (1.0 - math.cos(ang)), (hy - bevel_r) + bevel_r * math.sin(ang)))
    for k in range(9):
        ang = (math.pi * 0.5) * (k / 8.0)
        stations.append((bevel_r * (1.0 - math.cos(ang)), -(hy - bevel_r) - bevel_r * math.sin(ang)))
    stations.append((bevel_r + buf, -hy))

    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    rings = [
        [bm.verts.new((pts[i][0] + in_n[i].x * ins, yv, pts[i][1] + in_n[i].y * ins)) for i in range(m)]
        for ins, yv in stations
    ]
    for s in range(len(stations) - 1):
        r0, r1 = rings[s], rings[s + 1]
        for i in range(m):
            i1 = (i + 1) % m
            bm.faces.new((r0[i], r0[i1], r1[i1], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def create_backing_plate(name, outline_xz, thickness=0.06):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    m = len(outline_xz)
    hy = thickness * 0.5
    rings = []
    for sc, yv in ((0.95, -hy), (1.0, 0.0), (0.95, hy)):
        rings.append([bm.verts.new((x * sc, yv, z * sc)) for x, z in outline_xz])
    for s in range(2):
        r0, r1 = rings[s], rings[s + 1]
        for i in range(m):
            i1 = (i + 1) % m
            bm.faces.new((r0[i], r0[i1], r1[i1], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# 1. Feature 01: Chrome3DXRayLens
# ---------------------------------------------------------------------------
def render_xray_lens():
    clear_scene()
    mats = build_materials()
    setup_icon_studio(target=(0.0, 0.0, 1.15))

    root = bpy.data.objects.new("ROOT-XRay", None)
    link_obj(root)
    root.location = Vector((0.0, 0.0, 1.18))
    root.rotation_euler = Euler((math.radians(6), math.radians(9), math.radians(10)), "XYZ")

    path = [(1.12 * math.cos(2 * math.pi * i / 120), 0.90 * math.sin(2 * math.pi * i / 120)) for i in range(120)]
    prof = [
        (0.165 * math.copysign(abs(math.cos(2 * math.pi * j / 36)) ** (2 / 2.2), math.cos(2 * math.pi * j / 36)),
         0.21 * math.copysign(abs(math.sin(2 * math.pi * j / 36)) ** (2 / 2.2), math.sin(2 * math.pi * j / 36)))
        for j in range(36)
    ]
    ring = sweep_closed_xz("GEO-xray_ring", path, prof)
    assign_material(ring, mats["chrome"])
    ring.parent = root

    bl = create_tube("GEO-xray_bl", [(-0.36, -0.14, 0.36), (-0.82, -0.16, 0.0), (-0.36, -0.14, -0.36)], radius=0.145)
    assign_material(bl, mats["blue_light"])
    bl.parent = root

    br = create_tube("GEO-xray_br", [(0.36, -0.14, 0.36), (0.82, -0.16, 0.0), (0.36, -0.14, -0.36)], radius=0.145)
    assign_material(br, mats["blue"])
    br.parent = root

    sl = create_tube("GEO-xray_slash", [(0.19, -0.24, 0.72), (-0.18, -0.21, -0.70)], radius=0.152)
    assign_material(sl, mats["coral"])
    sl.parent = root

    # Floating Yellow & Chrome accent orbs (world space for crisp composition)
    yo = create_sphere("GEO-xray_yellow_orb", 0.25, (1.02, -0.28, 1.98))
    assign_material(yo, mats["yellow"])
    co = create_sphere("GEO-xray_chrome_orb", 0.16, (-1.08, -0.22, 1.88))
    assign_material(co, mats["chrome"])

    render_icon(
        os.path.join(PUBLIC_BRAND_DIR, "icon-xray-lens-3d.png"),
        cam_loc=(0.0, -6.7, 1.38),
        target=(0.0, 0.0, 1.15),
        lens=75.0,
    )


# ---------------------------------------------------------------------------
# 2. Feature 02: Chrome3DMapPin (True sculpted 3D Teardrop Pin + Orbit Ring + Cobalt Core)
# ---------------------------------------------------------------------------
def create_3d_map_pin_body(name):
    """Smooth volumetric 3D glossy map-pin teardrop built via metaball-like sculpted revolution + flattened thickness."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    # Build teardrop silhouette in XZ, then give smooth pillowed Y volume via analytic SDF-like bulge
    # Teardrop center of head at (0, 0, 0.38), head radius = 0.72, tip at (0, 0, -0.92)
    head_z = 0.36
    head_r = 0.72
    tip_z = -0.92

    # Outline points (CCW in XZ): circular top arc + smooth cubic Bezier curves down to rounded bottom tip
    outline = []
    # Top circular arc from -22 deg to 202 deg
    arc_n = 48
    a_start = math.radians(-22)
    a_end = math.radians(202)
    for k in range(arc_n + 1):
        a = a_start + (a_end - a_start) * (k / arc_n)
        outline.append((head_r * math.cos(a), head_z + head_r * math.sin(a)))

    # Left side curve down to tip
    p_l0 = Vector(outline[-1])
    p_l1 = Vector((-0.58, -0.35))
    p_l2 = Vector((-0.18, -0.78))
    p_tip_l = Vector((-0.055, tip_z + 0.02))
    for k in range(1, 20):
        t = k / 20.0
        p = (1 - t) ** 3 * p_l0 + 3 * (1 - t) ** 2 * t * p_l1 + 3 * (1 - t) * t ** 2 * p_l2 + t ** 3 * p_tip_l
        outline.append((p.x, p.y))

    # Rounded tip arc
    for k in range(1, 9):
        a = math.pi + math.pi * (k / 9.0)
        outline.append((0.055 * math.cos(a), (tip_z + 0.055) + 0.055 * math.sin(a)))

    # Right side curve back up to arc start
    p_r0 = Vector((0.055, tip_z + 0.02))
    p_r1 = Vector((0.18, -0.78))
    p_r2 = Vector((0.58, -0.35))
    p_r3 = Vector(outline[0])
    for k in range(1, 20):
        t = k / 20.0
        p = (1 - t) ** 3 * p_r0 + 3 * (1 - t) ** 2 * t * p_r1 + 3 * (1 - t) * t ** 2 * p_r2 + t ** 3 * p_r3
        outline.append((p.x, p.y))

    m = len(outline)
    cx, cz = 0.0, 0.16

    # Lushly rounded 3D pillow stations (back +Y -> rim -> front -Y)
    # Using cos/sin dome profile so it feels like a glossy 3D molded ceramic/acrylic pin!
    max_y = 0.30
    profile_n = 16
    rings = []
    for s in range(1, profile_n):
        phi = math.pi * (s / profile_n)  # 0 (back center) -> pi (front center)
        scale = math.sin(phi) ** 0.72
        y_val = max_y * math.cos(phi)
        ring = []
        for ox, oz in outline:
            px = cx + (ox - cx) * scale
            pz = cz + (oz - cz) * scale
            ring.append(bm.verts.new((px, y_val, pz)))
        rings.append(ring)

    v_back = bm.verts.new((cx, max_y, cz))
    v_front = bm.verts.new((cx, -max_y, cz))

    for i in range(m):
        i1 = (i + 1) % m
        bm.faces.new((v_back, rings[0][i1], rings[0][i]))
    for s in range(len(rings) - 1):
        r0, r1 = rings[s], rings[s + 1]
        for i in range(m):
            i1 = (i + 1) % m
            bm.faces.new((r0[i], r0[i1], r1[i1], r1[i]))
    for i in range(m):
        i1 = (i + 1) % m
        bm.faces.new((rings[-1][i], rings[-1][i1], v_front))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def render_map_pin():
    clear_scene()
    mats = build_materials()
    setup_icon_studio(target=(0.0, 0.0, 1.15))

    # Chrome Orbital Ring hovering around the lower pin tip
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.92,
        minor_radius=0.11,
        major_segments=96,
        minor_segments=32,
        location=(0.0, 0.0, 0.62),
        rotation=(math.radians(18.0), math.radians(-8.0), 0.0),
    )
    orbit = bpy.context.active_object
    orbit.name = "GEO-pin_chrome_orbit"
    shade_smooth(orbit)
    assign_material(orbit, mats["chrome"])

    # Pin assembly slightly tilted for rich 3D depth
    pin_grp = bpy.data.objects.new("GRP-MapPin", None)
    link_obj(pin_grp)
    pin_grp.location = Vector((0.0, 0.0, 1.32))
    pin_grp.rotation_euler = Euler((math.radians(6.0), math.radians(-8.0), math.radians(10.0)), "XYZ")

    pin_body = create_3d_map_pin_body("GEO-orange_map_pin")
    assign_material(pin_body, mats["orange"])
    pin_body.parent = pin_grp

    # White porcelain collar ring around central cobalt core (front & back symmetry)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.33,
        minor_radius=0.068,
        major_segments=64,
        minor_segments=24,
        location=(0.0, -0.24, 0.34),
        rotation=(math.radians(90.0), 0.0, 0.0),
    )
    collar = bpy.context.active_object
    collar.name = "GEO-pin_white_collar"
    shade_smooth(collar)
    assign_material(collar, mats["white"])
    collar.parent = pin_grp

    # Glossy Cobalt Blue Optical Core Dome seated in center of pin
    core = create_sphere("GEO-pin_cobalt_core", 0.305, (0.0, -0.25, 0.34))
    core.scale = (1.0, 0.65, 1.0)
    assign_material(core, mats["blue"])
    core.parent = pin_grp

    # Floating Canary Yellow Satellite Orb
    sat = create_sphere("GEO-pin_yellow_sat", 0.21, (0.94, -0.22, 1.98))
    assign_material(sat, mats["yellow"])

    render_icon(
        os.path.join(PUBLIC_BRAND_DIR, "icon-map-pin-3d.png"),
        cam_loc=(0.0, -6.8, 1.55),
        target=(0.0, 0.0, 1.18),
        lens=74.0,
    )


# ---------------------------------------------------------------------------
# 3. Feature 03: Chrome3DVsDuel
# ---------------------------------------------------------------------------
def render_vs_duel():
    clear_scene()
    mats = build_materials()
    setup_icon_studio(target=(0.0, 0.0, 1.15))

    root = bpy.data.objects.new("ROOT-VsDuel", None)
    link_obj(root)
    root.location = Vector((0.0, 0.0, 1.20))
    root.rotation_euler = Euler((math.radians(6.0), math.radians(7.0), math.radians(11.0)), "XYZ")

    path = rounded_rect_pts(1.88, 1.82, 0.44)
    prof = [
        (0.145 * math.copysign(abs(math.cos(2 * math.pi * j / 36)) ** (2 / 2.2), math.cos(2 * math.pi * j / 36)),
         0.20 * math.copysign(abs(math.sin(2 * math.pi * j / 36)) ** (2 / 2.2), math.sin(2 * math.pi * j / 36)))
        for j in range(36)
    ]
    frame = sweep_closed_xz("GEO-vs_chrome_frame", path, prof)
    assign_material(frame, mats["chrome"])
    frame.parent = root

    backing = create_backing_plate("GEO-vs_backplate", rounded_rect_pts(1.62, 1.56, 0.34), thickness=0.08)
    backing.location = Vector((0.0, 0.03, 0.0))
    assign_material(backing, mats["white"])
    backing.parent = root

    # Left Cobalt Play Prism pointing right
    left_tri = create_beveled_play("GEO-vs_left_blue", [(-0.56, -0.30), (0.00, 0.00), (-0.56, 0.30)], corner_r=0.11, depth=0.28, bevel_r=0.062)
    left_tri.location = Vector((-0.10, -0.14, 0.0))
    assign_material(left_tri, mats["blue"])
    left_tri.parent = root

    # Right Vivid Orange Play Prism pointing left
    right_tri = create_beveled_play("GEO-vs_right_orange", [(0.56, 0.30), (0.00, 0.00), (0.56, -0.30)], corner_r=0.11, depth=0.28, bevel_r=0.062)
    right_tri.location = Vector((0.10, -0.14, 0.0))
    assign_material(right_tri, mats["orange"])
    right_tri.parent = root

    # Center Canary Yellow Spark Orb
    spark = create_sphere("GEO-vs_center_spark", 0.215, (0.0, -0.28, 0.0))
    assign_material(spark, mats["yellow"])
    spark.parent = root

    render_icon(
        os.path.join(PUBLIC_BRAND_DIR, "icon-vs-duel-3d.png"),
        cam_loc=(0.0, -6.5, 1.38),
        target=(0.0, 0.0, 1.15),
        lens=76.0,
    )


# ---------------------------------------------------------------------------
# 4. Share Modal: Chrome3DShareCard
# ---------------------------------------------------------------------------
def render_share_card():
    clear_scene()
    mats = build_materials()
    setup_icon_studio(target=(0.0, 0.0, 1.15))
    # Keep cobalt reflection cards strictly outside the front planar normal of the orange Play prism
    c_right = bpy.data.objects.get("CARD-CobaltRight")
    if c_right:
        c_right.location = Vector((4.2, 0.8, 1.2))
        c_right.rotation_euler = (Vector((0.0, 0.0, 1.15)) - c_right.location).to_track_quat("-Z", "Y").to_euler()
    c_bot = bpy.data.objects.get("CARD-CobaltBot")
    if c_bot:
        c_bot.location = Vector((-1.2, 0.4, -1.6))
        c_bot.rotation_euler = (Vector((0.0, 0.0, 1.15)) - c_bot.location).to_track_quat("-Z", "Y").to_euler()
    # Slightly reduce Coat Weight on flat play prism so world cobalt dome doesn't tint center pink
    p_bsdf = mats["orange"].node_tree.nodes["Principled BSDF"]
    set_input(p_bsdf, "Coat Weight", 0.25)
    set_input(p_bsdf, "Roughness", 0.20)

    root = bpy.data.objects.new("ROOT-ShareCard", None)
    link_obj(root)
    root.location = Vector((-0.08, 0.0, 1.24))
    root.rotation_euler = Euler((math.radians(5.0), math.radians(-8.0), math.radians(-11.0)), "XYZ")

    path = rounded_rect_pts(1.58, 1.94, 0.38)
    prof = []
    for j in range(44):
        phi = 2 * math.pi * j / 44
        cp, sp = math.cos(phi), math.sin(phi)
        u = 0.145 * math.copysign(abs(cp) ** (2 / 2.4), cp)
        v = 0.20 * math.copysign(abs(sp) ** (2 / 2.4), sp)
        if abs(sp) > 0.42:
            v -= math.copysign(math.exp(-((u / (0.145 * 0.34)) ** 2)) * 0.045 * (abs(sp) - 0.42) / 0.58, v)
        prof.append((u, v))
    frame = sweep_closed_xz("GEO-share_frame", path, prof)
    assign_material(frame, mats["chrome"])
    frame.parent = root

    backing = create_backing_plate("GEO-share_backing", rounded_rect_pts(1.30, 1.66, 0.28), thickness=0.05)
    backing.location = Vector((0.0, 0.04, 0.0))
    assign_material(backing, mats["white"])
    backing.parent = root

    play = create_beveled_play("GEO-share_play", [(-0.24, -0.42), (0.46, 0.00), (-0.24, 0.42)], corner_r=0.14, depth=0.32, bevel_r=0.075)
    play.location = Vector((0.02, -0.17, 0.0))
    assign_material(play, mats["orange"])
    play.parent = root

    orb = create_sphere("GEO-share_chrome_orb", 0.21, (1.02, -0.20, 1.25))
    assign_material(orb, mats["chrome"])

    render_icon(
        os.path.join(PUBLIC_BRAND_DIR, "icon-share-card-3d.png"),
        cam_loc=(0.0, -6.7, 1.40),
        target=(0.0, 0.0, 1.20),
        lens=74.0,
    )


# ---------------------------------------------------------------------------
# 5. Empty / Error State: Chrome3DSearchEmpty
# ---------------------------------------------------------------------------
def render_search_empty():
    clear_scene()
    mats = build_materials()
    setup_icon_studio(target=(0.0, 0.0, 1.15))

    root = bpy.data.objects.new("ROOT-SearchEmpty", None)
    link_obj(root)
    root.location = Vector((-0.12, 0.0, 1.28))
    root.rotation_euler = Euler((math.radians(6.0), math.radians(6.0), math.radians(10.0)), "XYZ")

    # Circular chrome magnifier rim
    path = [(0.74 * math.cos(2 * math.pi * i / 96), 0.74 * math.sin(2 * math.pi * i / 96)) for i in range(96)]
    prof = [
        (0.14 * math.cos(2 * math.pi * j / 32), 0.18 * math.sin(2 * math.pi * j / 32))
        for j in range(32)
    ]
    rim = sweep_closed_xz("GEO-search_rim", path, prof)
    assign_material(rim, mats["chrome"])
    rim.parent = root

    # White porcelain lens disc
    disc_pts = [(0.62 * math.cos(2 * math.pi * i / 64), 0.62 * math.sin(2 * math.pi * i / 64)) for i in range(64)]
    disc = create_backing_plate("GEO-search_disc", disc_pts, thickness=0.06)
    disc.location = Vector((0.0, 0.03, 0.0))
    assign_material(disc, mats["white"])
    disc.parent = root

    # Chrome handle
    handle = create_tube("GEO-search_handle", [(0.56, 0.0, -0.56), (1.06, 0.0, -1.06)], radius=0.145)
    assign_material(handle, mats["chrome"])
    handle.parent = root

    # Vivid Orange 3D Cross (X)
    x1 = create_tube("GEO-search_x1", [(-0.28, -0.14, 0.28), (0.28, -0.14, -0.28)], radius=0.105)
    x2 = create_tube("GEO-search_x2", [(0.28, -0.16, 0.28), (-0.28, -0.16, -0.28)], radius=0.105)
    assign_material(x1, mats["orange"])
    assign_material(x2, mats["orange"])
    x1.parent = root
    x2.parent = root

    # Floating Yellow Orb
    yo = create_sphere("GEO-search_yellow_orb", 0.19, (0.88, -0.22, 1.94))
    assign_material(yo, mats["yellow"])

    render_icon(
        os.path.join(PUBLIC_BRAND_DIR, "icon-search-empty-3d.png"),
        cam_loc=(0.0, -6.8, 1.40),
        target=(0.0, 0.0, 1.15),
        lens=74.0,
    )


if __name__ == "__main__":
    import sys
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if "--only-share" in argv:
        render_share_card()
    else:
        render_xray_lens()
        render_map_pin()
        render_vs_duel()
        render_share_card()
        render_search_empty()
    print("ALL_FEATURE_ICONS_DONE")
