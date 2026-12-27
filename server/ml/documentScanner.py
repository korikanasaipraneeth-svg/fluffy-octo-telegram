import sys
import json
import os
import cv2
import numpy as np
from PIL import Image


def order_points(pts):
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]      # top-left
    rect[2] = pts[np.argmax(s)]      # bottom-right
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]   # top-right
    rect[3] = pts[np.argmax(diff)]   # bottom-left
    return rect


def four_point_transform(image, pts):
    rect = order_points(pts)
    (tl, tr, br, bl) = rect

    width_a = np.sqrt(((br[0] - bl[0]) ** 2) + ((br[1] - bl[1]) ** 2))
    width_b = np.sqrt(((tr[0] - tl[0]) ** 2) + ((tr[1] - tl[1]) ** 2))
    max_width = max(int(width_a), int(width_b))

    height_a = np.sqrt(((tr[0] - br[0]) ** 2) + ((tr[1] - br[1]) ** 2))
    height_b = np.sqrt(((tl[0] - bl[0]) ** 2) + ((tl[1] - bl[1]) ** 2))
    max_height = max(int(height_a), int(height_b))

    if max_width < 50 or max_height < 50:
        return image, False

    dst = np.array([
        [0, 0],
        [max_width - 1, 0],
        [max_width - 1, max_height - 1],
        [0, max_height - 1]
    ], dtype="float32")

    matrix = cv2.getPerspectiveTransform(rect, dst)
    warped = cv2.warpPerspective(image, matrix, (max_width, max_height))
    return warped, True


def is_already_flat(pts, img_w, img_h):
    rect = order_points(pts)
    contour_area = cv2.contourArea(rect)
    img_area = float(img_w * img_h)
    area_ratio = contour_area / img_area if img_area > 0 else 0

    # If the detected document covers >88% of the frame, it's already flat/cropped
    if area_ratio > 0.88:
        return True

    # Check if top/bottom edges are nearly horizontal
    (tl, tr, br, bl) = rect
    top_dy = abs(tr[1] - tl[1])
    bottom_dy = abs(br[1] - bl[1])
    if top_dy < img_h * 0.02 and bottom_dy < img_h * 0.02 and area_ratio > 0.75:
        return True

    return False


def scan_document(input_path, output_path):
    meta = {
        "boundaryDetected": False,
        "perspectiveCorrected": False,
        "isFlatDocument": True,
        "enhancementApplied": [],
        "warnings": []
    }

    # Load image via OpenCV (fallback to PIL for TIFF/WebP/exotic formats)
    image = cv2.imread(input_path)
    if image is None:
        pil_img = Image.open(input_path).convert("RGB")
        image = cv2.cvtColor(np.array(pil_img), cv2.COLOR_RGB2BGR)

    if image is None or image.size == 0:
        raise ValueError("Unable to decode image for document scanning.")

    orig_h, orig_w = image.shape[:2]

    # 1. Resize for fast, reliable edge/contour detection
    target_height = 800.0
    ratio = orig_h / target_height if orig_h > target_height else 1.0
    resized_w = max(1, int(orig_w / ratio))
    resized_h = max(1, int(orig_h / ratio))
    resized = cv2.resize(image, (resized_w, resized_h), interpolation=cv2.INTER_AREA)

    # 2. Grayscale + Gaussian Blur + Canny Edge Detection
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edged = cv2.Canny(blurred, 50, 180)

    # 3. Contour Detection for 4-corner document boundary
    contours, _ = cv2.findContours(edged.copy(), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:5]

    doc_contour = None
    for c in contours:
        peri = cv2.arcLength(c, True)
        approx = cv2.approxPolyDP(c, 0.02 * peri, True)
        if len(approx) == 4 and cv2.contourArea(approx) > (resized_w * resized_h * 0.15):
            doc_contour = approx.reshape(4, 2) * ratio
            break

    working = image.copy()
    if doc_contour is not None:
        meta["boundaryDetected"] = True
        if is_already_flat(doc_contour, orig_w, orig_h):
            meta["isFlatDocument"] = True
        else:
            warped, did_warp = four_point_transform(working, doc_contour.astype("float32"))
            if did_warp:
                working = warped
                meta["perspectiveCorrected"] = True
                meta["isFlatDocument"] = False
                meta["enhancementApplied"].append("perspective_correction")
    else:
        meta["warnings"].append("Document boundary not detected; using full-frame enhancement.")

    # 4. Convert to grayscale & apply CLAHE contrast enhancement (handles shadows/uneven lighting)
    work_gray = cv2.cvtColor(working, cv2.COLOR_BGR2GRAY)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(work_gray)
    meta["enhancementApplied"].append("clahe_contrast")

    # 5. Gentle sharpening (non-destructive unsharp mask)
    gaussian_3 = cv2.GaussianBlur(enhanced, (0, 0), 2.0)
    sharpened = cv2.addWeighted(enhanced, 1.35, gaussian_3, -0.35, 0)
    meta["enhancementApplied"].append("unsharp_mask")

    # Save as high-quality PNG for Tesseract OCR
    cv2.imwrite(output_path, sharpened)
    return meta


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"error": "Usage: documentScanner.py <input_path> <output_path>"}))
        sys.exit(1)

    in_path = sys.argv[1]
    out_path = sys.argv[2]
    try:
        result = scan_document(in_path, out_path)
        print(json.dumps(result))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)
