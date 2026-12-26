"""
CiteRay Hero 3D Showcase (v2 Production Master) — High-End Studio 3D Composition
Blender 5.3 (Cycles + AgX) procedural modeling, deep vivid enamel & liquid-chrome
PBR materials, high-contrast studio lighting, shadow-catcher transparent PNG & GLB export.

Usage:
  blender --background --python build_hero_showcase.py               # Production high-res renders + .blend + .glb
  blender --background --python build_hero_showcase.py -- --preview  # Fast 50% preview for look-dev verification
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


def link_obj(obj, collection=None):
    col = collection or bpy.context.scene.collection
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


# ---------------------------------------------------------------------------
# Procedural 3D Geometry Builders
# ---------------------------------------------------------------------------
def sweep_closed_loop(name, path_pts_2d, profile_uv, y_plane=0.0):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    n_path = len(path_pts_2d)
    n_prof = len(profile_uv)
    rings = []

    for i in range(n_path):
        x0, z0 = path_pts_2d[(i - 1) % n_path]
        xc, zc = path_pts_2d[i]
        x1, z1 = path_pts_2d[(i + 1) % n_path]

        p_curr = Vector((xc, y_plane, zc))
        tangent = Vector((x1 - x0, 0.0, z1 - z0)).normalized()
        normal = Vector((tangent.z, 0.0, -tangent.x)).normalized()
        depth_dir = Vector((0.0, 1.0, 0.0))

        ring = []
        for u, v in profile_uv:
            pos = p_curr + normal * u + depth_dir * v
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    for i in range(n_path):
        r0 = rings[i]
        r1 = rings[(i + 1) % n_path]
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


def create_sculpted_oval_ring(name, rx=1.42, rz=1.06, radial_w=0.185, depth_h=0.25, path_steps=160):
    """Left liquid-chrome oval torus with lushly rounded crown & subtle twin specular ridge."""
    path = [
        (rx * math.cos(2.0 * math.pi * i / path_steps), rz * math.sin(2.0 * math.pi * i / path_steps))
        for i in range(path_steps)
    ]

    prof_steps = 48
    profile = []
    for j in range(prof_steps):
        phi = 2.0 * math.pi * j / prof_steps
        cp = math.cos(phi)
        sp = math.sin(phi)
        u = radial_w * math.copysign(abs(cp) ** (2.0 / 2.2), cp)
        v = depth_h * math.copysign(abs(sp) ** (2.0 / 2.2), sp)
        if abs(sp) > 0.4:
            groove = 0.022 * math.cos(2.0 * math.pi * (u / (radial_w + 1e-6)))
            v += math.copysign(groove * (abs(sp) - 0.4), v)
        profile.append((u, v))

    return sweep_closed_loop(name, path, profile)


def create_rounded_rect_path(width, height, corner_r, arc_steps=20, seg_steps=12):
    hw = width * 0.5 - corner_r
    hh = height * 0.5 - corner_r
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
            pts.append((cx + corner_r * math.cos(a), cz + corner_r * math.sin(a)))
        nx, nz, na0, _ = corners[(idx + 1) % 4]
        p_start = Vector((cx + corner_r * math.cos(a1), cz + corner_r * math.sin(a1)))
        p_end = Vector((nx + corner_r * math.cos(na0), nz + corner_r * math.sin(na0)))
        for k in range(1, seg_steps):
            p = p_start.lerp(p_end, k / seg_steps)
            pts.append((p.x, p.y))
    return pts


def create_double_chrome_frame(name, width=1.94, height=2.34, corner_r=0.45, radial_w=0.165, depth_h=0.24):
    """Right architectural double-rimmed liquid-chrome portrait frame."""
    path = create_rounded_rect_path(width, height, corner_r, arc_steps=22, seg_steps=14)
    prof_steps = 56
    profile = []
    for j in range(prof_steps):
        phi = 2.0 * math.pi * j / prof_steps
        cp = math.cos(phi)
        sp = math.sin(phi)
        u = radial_w * math.copysign(abs(cp) ** (2.0 / 2.4), cp)
        v = depth_h * math.copysign(abs(sp) ** (2.0 / 2.4), sp)
        if abs(sp) > 0.42:
            channel = math.exp(-((u / (radial_w * 0.34)) ** 2)) * 0.055
            v -= math.copysign(channel * (abs(sp) - 0.42) / 0.58, v)
        profile.append((u, v))

    return sweep_closed_loop(name, path, profile)


def create_inner_porcelain_backing(name, width=1.62, height=2.02, corner_r=0.33, thickness=0.045):
    """Clean luminous satin-white architectural card core inside the right chrome frame."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    outline = create_rounded_rect_path(width, height, corner_r, arc_steps=16, seg_steps=8)
    m = len(outline)
    hy = thickness * 0.5

    stations = [
        (0.95, -hy),
        (0.99, -hy * 0.65),
        (1.00, 0.0),
        (0.99, hy * 0.65),
        (0.95, hy),
    ]
    rings = []
    for sc, y in stations:
        rings.append([bm.verts.new((x * sc, y, z * sc)) for x, z in outline])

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


def create_3d_tube_from_points(name, points, radius=0.175, cap_steps=10, seg_ring=36):
    smooth_pts = []
    if len(points) == 3:
        p0, p1, p2 = [Vector(p) for p in points]
        fillet_d = 0.22
        d01 = (p0 - p1).normalized()
        d21 = (p2 - p1).normalized()
        q0 = p1 + d01 * fillet_d
        q1 = p1 + d21 * fillet_d

        for k in range(10):
            smooth_pts.append(p0.lerp(q0, k / 10.0))
        for k in range(17):
            t = k / 16.0
            pt = (1 - t) ** 2 * q0 + 2 * (1 - t) * t * p1 + t ** 2 * q1
            smooth_pts.append(pt)
        for k in range(1, 11):
            smooth_pts.append(q1.lerp(p2, k / 10.0))
    else:
        p0, p1 = Vector(points[0]), Vector(points[1])
        for k in range(25):
            smooth_pts.append(p0.lerp(p1, k / 24.0))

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
    p_start = smooth_pts[0]
    v_start_pole = bm.verts.new(p_start - t0 * radius)
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        r_c = radius * math.sin(ang)
        z_c = -radius * math.cos(ang)
        ring = []
        for j in range(seg_ring):
            phi = 2.0 * math.pi * j / seg_ring
            pos = p_start + t0 * z_c + (n0 * math.cos(phi) + b0 * math.sin(phi)) * r_c
            ring.append(bm.verts.new(pos))
        all_rings.append(ring)

    for idx, pt in enumerate(smooth_pts):
        t, n, b = frame_at(idx)
        ring = []
        for j in range(seg_ring):
            phi = 2.0 * math.pi * j / seg_ring
            pos = pt + (n * math.cos(phi) + b * math.sin(phi)) * radius
            ring.append(bm.verts.new(pos))
        all_rings.append(ring)

    te, ne, be = frame_at(len(smooth_pts) - 1)
    p_end = smooth_pts[-1]
    for c in range(1, cap_steps):
        ang = (math.pi * 0.5) * (c / cap_steps)
        r_c = radius * math.cos(ang)
        z_c = radius * math.sin(ang)
        ring = []
        for j in range(seg_ring):
            phi = 2.0 * math.pi * j / seg_ring
            pos = p_end + te * z_c + (ne * math.cos(phi) + be * math.sin(phi)) * r_c
            ring.append(bm.verts.new(pos))
        all_rings.append(ring)
    v_end_pole = bm.verts.new(p_end + te * radius)

    first_ring = all_rings[0]
    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((v_start_pole, first_ring[j1], first_ring[j]))

    for r_idx in range(len(all_rings) - 1):
        r0 = all_rings[r_idx]
        r1 = all_rings[r_idx + 1]
        for j in range(seg_ring):
            j1 = (j + 1) % seg_ring
            bm.faces.new((r0[j], r0[j1], r1[j1], r1[j]))

    last_ring = all_rings[-1]
    for j in range(seg_ring):
        j1 = (j + 1) % seg_ring
        bm.faces.new((last_ring[j], last_ring[j1], v_end_pole))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def sample_rounded_triangle_xz(vertices, corner_r, arc_steps=18, edge_steps=10):
    pts = []
    n = len(vertices)
    for i in range(n):
        p_prev = Vector(vertices[(i - 1) % n])
        p_curr = Vector(vertices[i])
        p_next = Vector(vertices[(i + 1) % n])

        e_in = (p_curr - p_prev).normalized()
        e_out = (p_next - p_curr).normalized()
        n_in = Vector((e_in.y, -e_in.x))
        n_out = Vector((e_out.y, -e_out.x))

        a0 = math.atan2(n_in.y, n_in.x)
        a1 = math.atan2(n_out.y, n_out.x)
        da = a1 - a0
        while da < 0:
            da += 2.0 * math.pi
        if da > math.pi:
            da -= 2.0 * math.pi

        for k in range(arc_steps):
            a = a0 + da * (k / arc_steps)
            pts.append((p_curr.x + corner_r * math.cos(a), p_curr.y + corner_r * math.sin(a)))

        start_pt = Vector((p_curr.x + corner_r * math.cos(a1), p_curr.y + corner_r * math.sin(a1)))
        end_pt = Vector((p_next.x + corner_r * math.cos(a1), p_next.y + corner_r * math.sin(a1)))
        for k in range(1, edge_steps):
            p = start_pt.lerp(end_pt, k / edge_steps)
            pts.append((p.x, p.y))
    return pts


def create_clean_beveled_play_upright(name, inner_verts, corner_r=0.145, depth=0.36, bevel_r=0.115):
    """
    Precision-filleted upright 3D Play Prism facing -Y (camera) with true constant-radius
    inward normal fillets on both front & back and crystal-clear planar front crown
    (zero center pinching!).
    """
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    outline = sample_rounded_triangle_xz(inner_verts, corner_r, arc_steps=18, edge_steps=10)
    m = len(outline)

    # Exact inward normal in XZ plane for CCW polygon
    inward_normals = []
    for i in range(m):
        p_prev = Vector(outline[(i - 1) % m])
        p_next = Vector(outline[(i + 1) % m])
        tang = (p_next - p_prev).normalized()
        inward_normals.append(Vector((-tang.y, tang.x)))

    hy = depth * 0.5
    fillet_steps = 10
    stations = []

    # Back (+Y) buffer + fillet (ensure bevel_r + buffer < corner_r => ZERO self-intersection!)
    buf = min(0.010, bevel_r * 0.15)
    stations.append((bevel_r + buf, hy))
    for k in range(fillet_steps + 1):
        ang = (math.pi * 0.5) * (1.0 - k / fillet_steps)  # pi/2 -> 0
        inset = bevel_r * (1.0 - math.cos(ang))
        y_val = (hy - bevel_r) + bevel_r * math.sin(ang)
        stations.append((inset, y_val))

    # Front (-Y) fillet + buffer
    for k in range(fillet_steps + 1):
        ang = (math.pi * 0.5) * (k / fillet_steps)  # 0 -> pi/2
        inset = bevel_r * (1.0 - math.cos(ang))
        y_val = -(hy - bevel_r) - bevel_r * math.sin(ang)
        stations.append((inset, y_val))
    stations.append((bevel_r + buf, -hy))

    rings = []
    for inset, y_val in stations:
        ring = []
        for i in range(m):
            ox, oz = outline[i]
            nx, nz = inward_normals[i]
            ring.append(bm.verts.new((ox + nx * inset, y_val, oz + nz * inset)))
        rings.append(ring)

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


def create_orange_shard(name, location):
    inner_verts = [(-0.088, -0.058), (0.108, -0.018), (-0.030, 0.098)]
    obj = create_clean_beveled_play_upright(name, inner_verts, corner_r=0.040, depth=0.11, bevel_r=0.022)
    obj.location = Vector(location)
    obj.rotation_euler = Euler((math.radians(16), math.radians(-20), math.radians(-14)), "XYZ")
    return obj


def create_seamless_cyclorama(name, width=48.0, floor_depth=26.0, curve_r=6.0, wall_h=20.0, y_curve_start=6.5):
    """Curved L-shaped studio cyclorama sweep for seamless warm-white product photography backdrop."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    pts_yz = []
    # Floor from front (-floor_depth) to curve start
    pts_yz.append((-floor_depth, 0.0))
    pts_yz.append((y_curve_start, 0.0))
    # Smooth quarter-circle cove rising into vertical back wall
    cove_steps = 20
    for k in range(1, cove_steps + 1):
        ang = (math.pi * 0.5) * (k / cove_steps)
        y = y_curve_start + curve_r * math.sin(ang)
        z = curve_r * (1.0 - math.cos(ang))
        pts_yz.append((y, z))
    pts_yz.append((y_curve_start + curve_r, curve_r + wall_h))

    hw = width * 0.5
    rows = []
    for y, z in pts_yz:
        v_l = bm.verts.new((-hw, y, z))
        v_r = bm.verts.new((hw, y, z))
        rows.append((v_l, v_r))

    for i in range(len(rows) - 1):
        bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj)
    shade_smooth(obj)
    return obj


def create_sphere(name, radius, location, segments=64, rings=48):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=radius, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    return obj


# ---------------------------------------------------------------------------
# Physically-Based Studio Materials (Tuned for AgX Punchy — Rich Deep Brand Hues!)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    # 1. Liquid Mirror Chrome
    m_chrome = bpy.data.materials.new("MAT-liquid_chrome")
    m_chrome.use_nodes = True
    bsdf = m_chrome.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.90, 0.93, 0.97, 1.0))
    set_input(bsdf, "Metallic", 1.0)
    set_input(bsdf, "Roughness", 0.032)
    set_input(bsdf, "Coat Weight", 0.22)
    set_input(bsdf, "Coat Roughness", 0.012)
    mats["chrome"] = m_chrome

    # 2. Bright Electric Blue Acrylic (Left `<` bracket) — physically calibrated deep pigment!
    m_blue_l = bpy.data.materials.new("MAT-electric_blue_left")
    m_blue_l.use_nodes = True
    bsdf = m_blue_l.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.004, 0.048, 0.65, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.14)
    set_input(bsdf, "IOR", 1.50)
    set_input(bsdf, "Specular IOR Level", 0.45)
    set_input(bsdf, "Coat Weight", 0.72)
    set_input(bsdf, "Coat Roughness", 0.018)
    set_input(bsdf, "Coat IOR", 1.55)
    mats["blue_left"] = m_blue_l

    # 3. Deep Royal Cobalt Blue Acrylic (Right `>` bracket)
    m_blue_r = bpy.data.materials.new("MAT-deep_cobalt_right")
    m_blue_r.use_nodes = True
    bsdf = m_blue_r.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.0004, 0.010, 0.36, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.13)
    set_input(bsdf, "IOR", 1.50)
    set_input(bsdf, "Specular IOR Level", 0.46)
    set_input(bsdf, "Coat Weight", 0.75)
    set_input(bsdf, "Coat Roughness", 0.018)
    set_input(bsdf, "Coat IOR", 1.55)
    mats["blue_right"] = m_blue_r

    # 4. Coral-Orange Glossy Lacquer (Left `/` capsule slash)
    m_coral = bpy.data.materials.new("MAT-coral_orange_slash")
    m_coral.use_nodes = True
    bsdf = m_coral.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.80, 0.095, 0.004, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.14)
    set_input(bsdf, "IOR", 1.50)
    set_input(bsdf, "Specular IOR Level", 0.45)
    set_input(bsdf, "Coat Weight", 0.72)
    set_input(bsdf, "Coat Roughness", 0.018)
    mats["coral_orange"] = m_coral

    # 5. Deep Vivid Orange Automotive Lacquer (Right Play prism & micro shard — #FF4D00)
    m_play = bpy.data.materials.new("MAT-vivid_play_orange")
    m_play.use_nodes = True
    bsdf = m_play.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.64, 0.044, 0.0002, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.14)
    set_input(bsdf, "IOR", 1.50)
    set_input(bsdf, "Specular IOR Level", 0.45)
    set_input(bsdf, "Coat Weight", 0.72)
    set_input(bsdf, "Coat Roughness", 0.018)
    mats["play_orange"] = m_play

    # 6. Vibrant Canary Yellow Glossy Sphere (#FFD400)
    m_yellow = bpy.data.materials.new("MAT-canary_yellow_sphere")
    m_yellow.use_nodes = True
    bsdf = m_yellow.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.88, 0.54, 0.0002, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.10)
    set_input(bsdf, "IOR", 1.50)
    set_input(bsdf, "Specular IOR Level", 0.44)
    set_input(bsdf, "Coat Weight", 0.78)
    set_input(bsdf, "Coat Roughness", 0.016)
    mats["yellow"] = m_yellow

    # 7. Subtle Translucent White Frosted Backing inside Right Frame (fast, clean & luminous!)
    m_backing = bpy.data.materials.new("MAT-satin_white_backing")
    m_backing.use_nodes = True
    bsdf = m_backing.node_tree.nodes["Principled BSDF"]
    set_input(bsdf, "Base Color", (0.98, 0.985, 1.0, 1.0))
    set_input(bsdf, "Metallic", 0.0)
    set_input(bsdf, "Roughness", 0.25)
    set_input(bsdf, "Alpha", 0.88)
    set_input(bsdf, "Coat Weight", 0.45)
    set_input(bsdf, "Coat Roughness", 0.05)
    mats["backing"] = m_backing

    return mats


# ---------------------------------------------------------------------------
# High-Contrast Liquid-Chrome Studio Environment & Lighting
# ---------------------------------------------------------------------------
def build_studio_world():
    world = bpy.data.worlds.new("WORLD-HeroLiquidChrome")
    bpy.context.scene.world = world
    world.use_nodes = True
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputWorld")
    bg = nodes.new("ShaderNodeBackground")

    tex_coord = nodes.new("ShaderNodeTexCoord")
    mapping = nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value = (math.radians(24.0), 0.0, math.radians(-28.0))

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
    elems[0].color = (0.004, 0.055, 1.00, 1.0)    # Electric Cobalt lower/side sweep
    elems[1].position = 0.30
    elems[1].color = (0.010, 0.014, 0.025, 1.0)   # Obsidian dark contrast band

    e2 = ramp.color_ramp.elements.new(0.55)
    e2.color = (0.94, 0.96, 1.00, 1.0)            # Bright mirror-silver band

    e3 = ramp.color_ramp.elements.new(0.75)
    e3.color = (0.012, 0.018, 0.032, 1.0)         # Secondary crisp graphite band

    e4 = ramp.color_ramp.elements.new(0.92)
    e4.color = (0.010, 0.080, 1.00, 1.0)          # Electric Cobalt upper highlight

    links.new(tex_coord.outputs["Generated"], mapping.inputs["Vector"])
    links.new(mapping.outputs["Vector"], sep.inputs["Vector"])
    links.new(sep.outputs["Z"], map_r.inputs["Value"])
    links.new(map_r.outputs["Result"], ramp.inputs["Fac"])

    lp = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.28, 0.29, 0.31, 1.0)  # Balanced studio diffuse ambient
    links.new(lp.outputs["Is Glossy Ray"], mix.inputs["Factor"])
    links.new(ramp.outputs["Color"], mix.inputs["B"])         # High-contrast 3-tone reflection for chrome!

    links.new(mix.outputs["Result"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.80
    links.new(bg.outputs["Background"], out.inputs["Surface"])


def add_area_light(name, location, target, energy, size_x, size_y, color=(1.0, 1.0, 1.0), spread=math.pi):
    ldata = bpy.data.lights.new(name=name, type="AREA")
    ldata.energy = energy
    ldata.shape = "RECTANGLE"
    ldata.size = size_x
    ldata.size_y = size_y
    ldata.color = color
    if hasattr(ldata, "spread"):
        ldata.spread = spread
    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    link_obj(lobj)
    lobj.location = Vector(location)
    direction = Vector(target) - lobj.location
    lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    lobj.visible_camera = False
    return lobj


def add_reflection_card(name, location, target, sx, sy, color, emission_strength=0.0):
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=location)
    card = bpy.context.active_object
    card.name = name
    card.scale = (sx, sy, 1.0)
    direction = Vector(target) - Vector(location)
    card.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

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


def setup_hero_lighting(target=(0.0, 0.0, 1.48)):
    # 1. Overhead-Left Primary Studio Softbox — physically balanced irradiance for rich colors!
    add_area_light(
        "LGT-KeyStudio",
        location=(-3.6, -4.8, 6.4),
        target=target,
        energy=220.0,
        size_x=4.2,
        size_y=2.4,
        color=(1.0, 0.995, 0.985),
        spread=math.radians(105),
    )

    # 2. Broad Overhead Neutral Fill
    add_area_light(
        "LGT-OverheadFill",
        location=(2.2, -4.6, 5.8),
        target=target,
        energy=95.0,
        size_x=5.0,
        size_y=3.0,
        color=(0.98, 0.99, 1.0),
    )

    # 3. Overhead Back Rim Strip (razor-sharp silver silhouette separation)
    add_area_light(
        "LGT-TopRim",
        location=(0.0, 3.2, 6.0),
        target=target,
        energy=145.0,
        size_x=8.5,
        size_y=1.0,
        color=(1.0, 1.0, 1.0),
    )

    # 4. Crisp Diagonal Highlight Strip aimed at Right Play Prism upper diagonal edge
    add_area_light(
        "LGT-PlayDiagonalAccent",
        location=(3.4, -3.5, 4.4),
        target=(1.8, -0.1, 1.6),
        energy=68.0,
        size_x=2.2,
        size_y=0.32,
        color=(1.0, 1.0, 1.0),
        spread=math.radians(72),
    )

    # 5. Electric Cobalt Chrome Reflection Strips (grazing angles => intense #0038FF bands on chrome rings & orbs!)
    add_reflection_card(
        "CARD-CobaltLowerLeft",
        location=(-2.0, -4.2, 0.15),
        target=(-1.7, 0.0, 1.3),
        sx=4.2,
        sy=2.0,
        color=(0.002, 0.055, 1.0),
        emission_strength=10.5,
    )
    add_reflection_card(
        "CARD-CobaltRightFlank",
        location=(5.4, -2.6, 1.35),
        target=(1.8, 0.0, 1.55),
        sx=3.0,
        sy=4.6,
        color=(0.002, 0.055, 1.0),
        emission_strength=10.5,
    )

    # 6. Deep Obsidian Negative Fill Cards (creates dramatic jet-black liquid chrome ribbons!)
    add_reflection_card(
        "CARD-NegFillUpperLeft",
        location=(-4.2, -3.2, 3.4),
        target=(-1.7, 0.0, 1.5),
        sx=3.2,
        sy=2.6,
        color=(0.001, 0.001, 0.002),
        emission_strength=0.0,
    )
    add_reflection_card(
        "CARD-NegFillCenter",
        location=(0.3, -3.0, 0.9),
        target=(1.5, 0.0, 1.5),
        sx=2.2,
        sy=3.4,
        color=(0.001, 0.001, 0.002),
        emission_strength=0.0,
    )

    # 7. Crisp Mirror-White Studio Reflection Strips
    add_reflection_card(
        "CARD-WhiteStripLeft",
        location=(-5.6, -2.8, 1.6),
        target=(-1.7, 0.0, 1.45),
        sx=2.4,
        sy=3.8,
        color=(1.0, 1.0, 1.0),
        emission_strength=6.0,
    )
    add_reflection_card(
        "CARD-WhiteStripTopRight",
        location=(2.8, -3.8, 4.6),
        target=(1.7, 0.0, 1.6),
        sx=3.6,
        sy=1.6,
        color=(1.0, 1.0, 1.0),
        emission_strength=6.0,
    )


# ---------------------------------------------------------------------------
# Camera & Cycles Settings
# ---------------------------------------------------------------------------
def add_camera(name, location, target, lens=68.0):
    cdata = bpy.data.cameras.new(name)
    cdata.lens = lens
    cdata.sensor_width = 36.0
    cobj = bpy.data.objects.new(name, cdata)
    link_obj(cobj)
    cobj.location = Vector(location)
    direction = Vector(target) - cobj.location
    cobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cobj


def configure_cycles(scene, samples=96, res_x=1600, res_y=780, transparent=True):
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

    # Khronos PBR Neutral preserves vivid brand colors + smooth specular roll-off!
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = -0.10
    scene.view_settings.gamma = 1.0


# ---------------------------------------------------------------------------
# Main Hero Scene Assembly
# ---------------------------------------------------------------------------
def build_hero_showcase():
    clear_scene()
    scene = bpy.context.scene
    mats = build_materials()
    build_studio_world()

    root = bpy.data.objects.new("ROOT-CiteRayHero", None)
    link_obj(root)

    # =========================================================================
    # LEFT GROUP: Sculpted Liquid-Chrome Oval Ring + 3D `</>` Code Emblem
    # =========================================================================
    left_grp = bpy.data.objects.new("GRP-LeftCodeEmblem", None)
    link_obj(left_grp)
    left_grp.location = Vector((-1.78, 0.0, 1.50))
    left_grp.rotation_euler = Euler((math.radians(5.0), math.radians(8.0), math.radians(10.0)), "XYZ")
    left_grp.parent = root

    oval_ring = create_sculpted_oval_ring(
        "GEO-left_chrome_oval_ring",
        rx=1.42,
        rz=1.06,
        radial_w=0.185,
        depth_h=0.25,
    )
    assign_material(oval_ring, mats["chrome"])
    oval_ring.parent = left_grp

    bracket_l = create_3d_tube_from_points(
        "GEO-code_bracket_left",
        points=[(-0.46, -0.15, 0.44), (-1.04, -0.17, 0.0), (-0.46, -0.15, -0.44)],
        radius=0.178,
    )
    assign_material(bracket_l, mats["blue_left"])
    bracket_l.parent = left_grp

    bracket_r = create_3d_tube_from_points(
        "GEO-code_bracket_right",
        points=[(0.46, -0.15, 0.44), (1.04, -0.17, 0.0), (0.46, -0.15, -0.44)],
        radius=0.178,
    )
    assign_material(bracket_r, mats["blue_right"])
    bracket_r.parent = left_grp

    slash = create_3d_tube_from_points(
        "GEO-code_slash_orange",
        points=[(0.24, -0.28, 0.90), (-0.22, -0.24, -0.88)],
        radius=0.188,
    )
    assign_material(slash, mats["coral_orange"])
    slash.parent = left_grp

    # =========================================================================
    # RIGHT GROUP: Tilted Double-Chrome Frame + Satin Backing + 3D Play Prism
    # =========================================================================
    right_grp = bpy.data.objects.new("GRP-RightPlayCard", None)
    link_obj(right_grp)
    right_grp.location = Vector((1.78, 0.06, 1.58))
    right_grp.rotation_euler = Euler((math.radians(4.0), math.radians(-7.5), math.radians(-11.0)), "XYZ")
    right_grp.parent = root

    rect_frame = create_double_chrome_frame(
        "GEO-right_chrome_frame",
        width=1.94,
        height=2.34,
        corner_r=0.45,
        radial_w=0.165,
        depth_h=0.24,
    )
    assign_material(rect_frame, mats["chrome"])
    rect_frame.parent = right_grp

    backing = create_inner_porcelain_backing(
        "GEO-right_satin_backing",
        width=1.62,
        height=2.02,
        corner_r=0.33,
        thickness=0.045,
    )
    backing.location = Vector((0.0, 0.04, 0.0))
    assign_material(backing, mats["backing"])
    backing.parent = right_grp

    # Clean beveled Play prism (bevel_r=0.105 < corner_r=0.195 => ZERO self-intersection!)
    play_verts = [
        (-0.30, -0.53),
        (0.57, 0.00),
        (-0.30, 0.53),
    ]
    play_prism = create_clean_beveled_play_upright(
        "GEO-right_orange_play_prism",
        inner_verts=play_verts,
        corner_r=0.195,
        depth=0.36,
        bevel_r=0.105,
    )
    play_prism.location = Vector((0.02, -0.19, 0.0))
    assign_material(play_prism, mats["play_orange"])
    play_prism.parent = right_grp

    # =========================================================================
    # FLOATING STUDIO ORBS & ACCENTS
    # =========================================================================
    yellow_orb = create_sphere("GEO-yellow_hero_sphere", radius=0.42, location=(0.06, -0.32, 2.50))
    assign_material(yellow_orb, mats["yellow"])
    yellow_orb.parent = root

    orb_ul = create_sphere("GEO-chrome_orb_upper_left", radius=0.225, location=(-3.36, -0.25, 2.38))
    assign_material(orb_ul, mats["chrome"])
    orb_ul.parent = root

    orb_mid_low = create_sphere("GEO-chrome_orb_mid_low", radius=0.185, location=(0.24, -0.45, 0.72))
    assign_material(orb_mid_low, mats["chrome"])
    orb_mid_low.parent = root

    orb_right = create_sphere("GEO-chrome_orb_right", radius=0.25, location=(3.28, -0.18, 1.72))
    assign_material(orb_right, mats["chrome"])
    orb_right.parent = root

    shard = create_orange_shard("GEO-orange_accent_shard", location=(-0.56, -0.42, 0.56))
    shard.scale = (1.15, 1.15, 1.15)
    assign_material(shard, mats["play_orange"])
    shard.parent = root

    # =========================================================================
    # STUDIO FLOOR (Shadow Catcher for Transparent PNG) + SEAMLESS CYCLORAMA (Showcase)
    # =========================================================================
    bpy.ops.mesh.primitive_plane_add(size=42.0, location=(0.0, 0.0, 0.0))
    floor = bpy.context.active_object
    floor.name = "ENV-shadow_catcher_floor"
    m_floor = bpy.data.materials.new("MAT-studio_floor")
    m_floor.use_nodes = True
    f_bsdf = m_floor.node_tree.nodes["Principled BSDF"]
    set_input(f_bsdf, "Base Color", hex_to_linear("#FAF9F6"))
    set_input(f_bsdf, "Roughness", 0.72)
    set_input(f_bsdf, "Specular IOR Level", 0.12)
    assign_material(floor, m_floor)

    cyclorama = create_seamless_cyclorama("ENV-studio_cyclorama")
    assign_material(cyclorama, m_floor)

    # Extra clean studio backdrop illumination for cyclorama wall
    add_area_light(
        "LGT-CycloramaWallWash",
        location=(0.0, 1.5, 7.2),
        target=(0.0, 9.5, 2.8),
        energy=420.0,
        size_x=16.0,
        size_y=3.5,
        color=(1.0, 0.995, 0.985),
    )

    setup_hero_lighting(target=(0.0, 0.0, 1.48))

    # Full-composition framing with generous breathing room around all floating orbs & shadows!
    cam_hero = add_camera("CAM-HeroFront", location=(0.0, -15.6, 1.85), target=(0.0, 0.0, 1.44), lens=62.0)
    cam_angle = add_camera("CAM-HeroAngle", location=(-4.6, -13.8, 3.25), target=(0.0, 0.0, 1.42), lens=58.0)
    scene.camera = cam_hero

    samples = 36 if IS_PREVIEW else 96

    if not IS_PREVIEW:
        blend_path = os.path.join(OUT_DIR, "citeray_hero_showcase.blend")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)
        print(f"SAVED_BLEND: {blend_path}")

        bpy.ops.object.select_all(action="DESELECT")
        for obj in bpy.data.objects:
            if obj.name.startswith("GEO-") or obj.name.startswith("GRP-") or obj.name.startswith("ROOT-"):
                obj.select_set(True)
        glb_path = os.path.join(PUBLIC_BRAND_DIR, "citeray-hero-3d.glb")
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

    # Render 1: Transparent RGBA Hero PNG with Cycles Shadow Catcher
    floor.hide_render = False
    floor.is_shadow_catcher = True
    cyclorama.hide_render = True
    scene.camera = cam_hero
    configure_cycles(scene, samples=samples, res_x=1600, res_y=780, transparent=True)
    hero_png = os.path.join(OUT_DIR if IS_PREVIEW else PUBLIC_BRAND_DIR, "preview_hero.png" if IS_PREVIEW else "citeray-hero-3d.png")
    scene.render.filepath = hero_png
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED_HERO_TRANSPARENT: {hero_png}")

    # Render 2: Studio Presentation Render (1600x900 on Seamless Warm-White Cyclorama)
    floor.hide_render = True
    cyclorama.hide_render = False
    scene.camera = cam_hero
    configure_cycles(scene, samples=samples, res_x=1600, res_y=900, transparent=False)
    studio_png = os.path.join(OUT_DIR, "preview_hero_studio.png" if IS_PREVIEW else "citeray_hero_showcase_studio.png")
    scene.render.filepath = studio_png
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED_HERO_STUDIO: {studio_png}")

    # Render 3: 3/4 Oblique Angle Detail Shot
    if not IS_PREVIEW:
        scene.camera = cam_angle
        configure_cycles(scene, samples=samples, res_x=1600, res_y=900, transparent=False)
        angle_png = os.path.join(OUT_DIR, "citeray_hero_showcase_angle.png")
        scene.render.filepath = angle_png
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED_HERO_ANGLE: {angle_png}")


if __name__ == "__main__":
    build_hero_showcase()
