"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  uploadStoreImageByFile,
  delateStoreImage,
  getImageByPath,
} from "@/firebase/clientUtils";
import Button from "@/components/refactored/Button";
import { IMAGE_UPLOAD_TYPES } from "@/constant/image";
import { isImageUploadLimitError } from "@/utils/image";
import styles from "./StoreImageUpload.module.css";

const UPLOAD_LIMIT_MESSAGE =
  "照片太大或格式不支援（JPG / PNG / WebP / GIF，5 MB 以內）";

interface UploadedImage {
  path: string;
  url: string;
}

export default function StoreImageUpload({
  storeId,
  onDone,
  initialImages,
  note,
  onImagesChanged,
  onUploadsChange,
  heading = "上傳店面照片",
  headingBadge,
}: {
  storeId: string;
  /** When provided, renders a final action button. Omit in inline/edit contexts. */
  onDone?: () => void;
  /** Existing Storage paths to pre-load as already-uploaded thumbnails. */
  initialImages?: string[];
  /** Overrides the default create-flow helper note. */
  note?: string;
  /** Called after any successful upload or delete (used to trigger re-review). */
  onImagesChanged?: () => void | Promise<void>;
  /** Called with the uploaded photos' URLs whenever they change (the /sell preview card). */
  onUploadsChange?: (urls: string[]) => void;
  /** Section heading; defaults to the create-flow label. */
  heading?: string;
  /** Small pill beside the heading, e.g. flagging that this block saves on its own. */
  headingBadge?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const MAX_IMAGES = 5;
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onUploadsChangeRef = useRef(onUploadsChange);
  onUploadsChangeRef.current = onUploadsChange;

  useEffect(() => {
    onUploadsChangeRef.current?.(uploadedImages.map(({ url }) => url));
  }, [uploadedImages]);

  // * pre-load existing images (edit flow) into the same thumbnail grid
  useEffect(() => {
    if (!initialImages || initialImages.length === 0) return;
    let active = true;
    Promise.all(
      initialImages.map(async (path) => ({
        path,
        url: await getImageByPath(path),
      })),
    ).then((resolved) => {
      if (active) setUploadedImages(resolved);
    });
    return () => {
      active = false;
    };
  }, [initialImages]);

  // * the image op has already committed to Firestore; if only the follow-up
  // * (e.g. resetting an approved listing to re-review) fails, surface that
  // * distinctly so the seller isn't left thinking nothing changed.
  async function syncAfterImageChange(failureMessage: string) {
    try {
      await onImagesChanged?.();
    } catch {
      setError(failureMessage);
    }
  }

  async function handleUpload() {
    if (!pendingFile) return;
    setUploading(true);
    setError(null);
    let uploaded = false;
    try {
      const snapshot = await uploadStoreImageByFile(storeId, pendingFile);
      const url = await getImageByPath(snapshot.metadata.fullPath);
      setUploadedImages((previous) => [
        ...previous,
        { path: snapshot.metadata.fullPath, url },
      ]);
      setPendingFile(null);
      uploaded = true;
    } catch (uploadError) {
      setError(
        isImageUploadLimitError(uploadError)
          ? UPLOAD_LIMIT_MESSAGE
          : "上傳失敗，請稍後再試",
      );
    }
    if (uploaded) {
      await syncAfterImageChange(
        "照片已上傳，但重新送審狀態更新失敗，請重新整理確認狀態",
      );
    }
    setUploading(false);
  }

  async function handleDelete(path: string) {
    setError(null);
    let deleted = false;
    try {
      await delateStoreImage(storeId, path);
      setUploadedImages((previous) =>
        previous.filter((image) => image.path !== path),
      );
      deleted = true;
    } catch {
      setError("刪除失敗，請稍後再試");
    }
    if (deleted) {
      await syncAfterImageChange(
        "照片已刪除，但重新送審狀態更新失敗，請重新整理確認狀態",
      );
    }
  }

  return (
    <div className={styles.wrapper}>
      <h2 className={styles.heading}>
        {heading}
        {headingBadge && (
          <span className={styles.headingBadge}>{headingBadge}</span>
        )}
        <span className={styles.imageCount}>
          {uploadedImages.length} / {MAX_IMAGES}
        </span>
      </h2>

      <p className={styles.successNote}>
        {note ??
          "店面資料已送出！可上傳照片讓買家更了解您的店面，也可直接略過。"}
      </p>

      {uploadedImages.length > 0 && (
        <div className={styles.imageGrid}>
          {uploadedImages.map(({ path, url }) => (
            <div key={path} className={styles.imageRow}>
              <Image
                src={url}
                width={120}
                height={90}
                alt="store image"
                className={styles.thumbnail}
              />
              <button
                type="button"
                className={styles.deleteBtn}
                onClick={() => handleDelete(path)}
              >
                刪除
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={styles.pickerArea}>
        {pendingFile ? (
          <div className={styles.previewRow}>
            <Image
              src={URL.createObjectURL(pendingFile)}
              width={120}
              height={90}
              alt="preview"
              className={styles.previewThumb}
            />
            <span className={styles.previewName}>{pendingFile.name}</span>
          </div>
        ) : null}

        <div className={styles.fileInputWrap}>
          <button
            type="button"
            className={styles.selectBtn}
            disabled={uploadedImages.length >= MAX_IMAGES}
            onClick={() => inputRef.current?.click()}
          >
            {pendingFile ? "重新選擇" : "選擇照片"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_UPLOAD_TYPES.join(",")}
            style={{ display: "none" }}
            onChange={(event) => {
              if (event.target.files?.[0]) {
                setPendingFile(event.target.files[0]);
                setError(null);
              }
            }}
          />
          <button
            type="button"
            className={styles.uploadBtn}
            disabled={!pendingFile || uploading}
            onClick={handleUpload}
          >
            {uploading ? "上傳中..." : "上傳"}
          </button>
        </div>
      </div>

      {error && <p className={styles.errorMsg}>{error}</p>}

      {onDone && (
        <div className={styles.actions}>
          <Button variant="mus" onClick={onDone}>
            {uploadedImages.length > 0 ? "完成刊登" : "略過，完成刊登"}
          </Button>
        </div>
      )}
    </div>
  );
}
