"use client";
import { useEffect, useState, useCallback } from "react";
import { getStoreById, editStoreById } from "@/firebase/clientUtils";
import {
  Input,
  Skeleton,
  Typography,
  Button,
  notification,
  Checkbox,
  Select,
  Tag,
} from "antd";
import { useRouter, usePathname } from "next/navigation";

import type { Store } from "@/types";
import {
  formatPriceRange,
  isDigitalAsset,
  digitalAssetWriteFields,
} from "@/utils/store";
import { STORE_TAGS } from "@/constant/storeTags";
import { STORE_CATEGORIES } from "@/constant/storeType";
import { EQUIPMENT_OPTIONS } from "@/constant/storeEquipment";
import {
  getStoreCities,
  getStoreDistrictByCity,
} from "@/constant/StoreLocation";
import DigitalAssetFields from "../../_components/DigitalAssetFields";
import {
  ACQUISITION_SOURCES,
  ACQUISITION_SOURCE_OTHER,
  ACQUISITION_SOURCE_OTHER_MAX,
} from "@/constant/acquisitionSource";
import { acquisitionSourceWriteFields } from "@/utils/acquisitionSource";

interface EditStoreProps {
  params: { storeId: Store["id"] };
}

export default function EditStore({ params }: EditStoreProps) {
  const [store, setStore] = useState<Store | undefined>(undefined);
  const [storeCloned, setStoreCloned] = useState<Store | undefined>(undefined);
  const [api, contextHolder] = notification.useNotification();
  const router = useRouter();
  const pathName = usePathname();

  const fetchStore = useCallback(async () => {
    const fetchedStore = await getStoreById(params.storeId);
    setStore(fetchedStore);
  }, [params.storeId]);

  useEffect(() => {
    fetchStore();
  }, [fetchStore]);

  useEffect(() => {
    setStoreCloned(store);
  }, [store]);

  const handleUpdateStore = async () => {
    // * listings from before 「您從哪裡知道 Bezold？」 have no source: write
    // * nothing for them rather than undefined
    const acquisitionFields = storeCloned?.acquisitionSource
      ? acquisitionSourceWriteFields({
          acquisitionSource: storeCloned.acquisitionSource,
          acquisitionSourceOther: storeCloned.acquisitionSourceOther ?? "",
        })
      : {};
    if (storeCloned && isDigitalAsset(storeCloned)) {
      // * listingType is fixed after creation; location fields stay ""
      await editStoreById(params.storeId, {
        storeName: storeCloned.storeName,
        description: storeCloned.description,
        price: Number(storeCloned.price) || 0,
        priceNegotiable: !!storeCloned.priceNegotiable,
        tags: storeCloned.tags ?? [],
        ...digitalAssetWriteFields(storeCloned),
        ...acquisitionFields,
      });
      api.success({
        message: "Successfuly update store",
        description: `Successfuly update store ${store?.storeName}`,
      });
    } else if (storeCloned) {
      await editStoreById(params.storeId, {
        storeName: storeCloned.storeName,
        location: storeCloned.location,
        description: storeCloned.description,
        price: Number(storeCloned.price) || 0,
        priceNegotiable: !!storeCloned.priceNegotiable,
        tags: storeCloned.tags ?? [],
        category: storeCloned.category,
        city: storeCloned.city,
        district: storeCloned.district,
        ...(storeCloned.areaPing !== undefined
          ? { areaPing: storeCloned.areaPing }
          : {}),
        ...(storeCloned.monthlyRent !== undefined
          ? { monthlyRent: storeCloned.monthlyRent }
          : {}),
        ...(storeCloned.equipment !== undefined
          ? { equipment: storeCloned.equipment }
          : {}),
        ...acquisitionFields,
      });
      api.success({
        message: "Successfuly update store",
        description: `Successfuly update store ${store?.storeName}`,
      });
    }
  };

  const handleStoreFieldChange = (
    key: keyof Store,
    value: Store[keyof Store],
  ) => {
    if (!storeCloned) return;
    setStoreCloned({
      ...storeCloned,
      [key]: value,
    });
  };

  if (!storeCloned) {
    return (
      <div className="p-[16px]">
        <Skeleton active />
      </div>
    );
  }

  const isDigital = isDigitalAsset(storeCloned);

  // * live preview of the buyer-facing 頂讓金 label (invalid input → no preview)
  const priceTrimmed = String(storeCloned.price ?? "").trim();
  const previewValue = priceTrimmed ? Number(priceTrimmed) : 0;
  const pricePreview =
    !Number.isNaN(previewValue) && previewValue >= 0
      ? formatPriceRange(
          previewValue,
          isDigital ? Number(storeCloned.priceMax) : undefined,
          !!storeCloned.priceNegotiable,
        )
      : null;

  return (
    <div className="p-[16px]">
      <Typography.Title level={5}>刊登類型 Listing Type</Typography.Title>
      <Tag color={isDigital ? "purple" : "default"}>
        {isDigital ? "數位資產" : "實體店面"}
      </Tag>
      <Typography.Title level={5}>Store Name</Typography.Title>
      <Input
        defaultValue={storeCloned?.storeName}
        onChange={(e) => handleStoreFieldChange("storeName", e.target.value)}
      ></Input>
      {!isDigital && (
        <>
          <Typography.Title level={5}>City</Typography.Title>
          <Select
            defaultValue={storeCloned?.city}
            style={{ width: "100%" }}
            onChange={(val) => handleStoreFieldChange("city", val)}
            options={getStoreCities()}
          />
          <Typography.Title level={5}>District</Typography.Title>
          <Select
            defaultValue={storeCloned?.district}
            style={{ width: "100%" }}
            onChange={(val) => handleStoreFieldChange("district", val)}
            options={getStoreDistrictByCity(storeCloned?.city)}
          />
          <Typography.Title level={5}>Location</Typography.Title>
          <Input
            defaultValue={storeCloned?.location}
            onChange={(e) => handleStoreFieldChange("location", e.target.value)}
          ></Input>
        </>
      )}
      <Typography.Title level={5}>Description</Typography.Title>
      <Input.TextArea
        defaultValue={storeCloned?.description}
        autoSize={{ minRows: 4 }}
        onChange={(e) => handleStoreFieldChange("description", e.target.value)}
      ></Input.TextArea>
      <Typography.Title level={5}>
        {isDigital ? "Price（區間下限）" : "Price"}
      </Typography.Title>
      <Input
        defaultValue={storeCloned?.price}
        onChange={(e) => handleStoreFieldChange("price", e.target.value)}
      ></Input>
      <Checkbox
        style={{ marginTop: 8 }}
        checked={!!storeCloned.priceNegotiable}
        onChange={(e) =>
          handleStoreFieldChange("priceNegotiable", e.target.checked)
        }
      >
        價格可議（買家洽談）
      </Checkbox>
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}
      >
        顯示規則：
        <br />• 填數字、不勾可議 → <b>NT$ X 萬</b>（固定價）
        <br />• 填數字、勾可議 → <b>NT$ X 萬（可面議）</b>
        <br />• 填 0、勾可議 → <b>面議</b>（不顯示價格，SEO 不帶價）
        <br />• 填 0、不勾可議 → <b>免頂讓金</b>（買家承接租約）
      </Typography.Paragraph>
      {pricePreview && (
        <Typography.Paragraph style={{ marginTop: 4, marginBottom: 0 }}>
          買家會看到：<Typography.Text strong>{pricePreview}</Typography.Text>
        </Typography.Paragraph>
      )}
      {isDigital && (
        <DigitalAssetFields
          values={storeCloned}
          onChange={handleStoreFieldChange}
        />
      )}
      <Typography.Title level={5}>Currency</Typography.Title>
      <Input defaultValue={storeCloned?.currency} disabled></Input>
      <Typography.Title level={5}>Tags</Typography.Title>
      <Checkbox.Group
        style={{ width: "100%" }}
        defaultValue={storeCloned?.tags}
        onChange={(e) => {
          handleStoreFieldChange("tags", e as string[]);
        }}
      >
        {STORE_TAGS.map((tag) => {
          return (
            <Checkbox key={tag.key} value={tag.key}>
              {tag.label}
            </Checkbox>
          );
        })}
      </Checkbox.Group>
      {!isDigital && (
        <>
          <Typography.Title level={5}>Category</Typography.Title>
          <Select
            defaultValue={storeCloned?.category}
            style={{ width: "100%" }}
            onChange={(val) => handleStoreFieldChange("category", val)}
            options={STORE_CATEGORIES.map((category) => {
              return {
                label: category.label,
                value: category.key,
              };
            })}
          />
          <Typography.Title level={5}>
            坪數 Area Ping (optional)
          </Typography.Title>
          <Input
            defaultValue={storeCloned?.areaPing}
            placeholder="e.g. 25"
            onChange={(event) =>
              handleStoreFieldChange(
                "areaPing",
                Number(event.target.value) || undefined,
              )
            }
          />
          <Typography.Title level={5}>
            租金 Monthly Rent TWD (optional)
          </Typography.Title>
          <Input
            defaultValue={storeCloned?.monthlyRent}
            placeholder="e.g. 50000"
            onChange={(event) =>
              handleStoreFieldChange(
                "monthlyRent",
                Number(event.target.value) || undefined,
              )
            }
          />
          <Typography.Title level={5}>
            設備 Equipment (optional)
          </Typography.Title>
          <Select
            defaultValue={storeCloned?.equipment}
            allowClear
            style={{ width: "100%" }}
            onChange={(val) => handleStoreFieldChange("equipment", val)}
            options={EQUIPMENT_OPTIONS.map((option) => ({
              label: option.label,
              value: option.value,
            }))}
          />
        </>
      )}
      <Typography.Title level={5}>
        您從哪裡知道 Bezold？ Acquisition source
      </Typography.Title>
      <Select
        defaultValue={storeCloned?.acquisitionSource}
        placeholder="未填（刊登早於此問題）"
        style={{ width: "100%" }}
        onChange={(value) => handleStoreFieldChange("acquisitionSource", value)}
        options={ACQUISITION_SOURCES.map((option) => ({
          label: option.label,
          value: option.value,
        }))}
      />
      {storeCloned?.acquisitionSource === ACQUISITION_SOURCE_OTHER && (
        <>
          <Typography.Title level={5}>其他 Other source</Typography.Title>
          <Input
            defaultValue={storeCloned?.acquisitionSourceOther}
            maxLength={ACQUISITION_SOURCE_OTHER_MAX}
            onChange={(event) =>
              handleStoreFieldChange(
                "acquisitionSourceOther",
                event.target.value,
              )
            }
          />
        </>
      )}

      <div className="flex justify-end gap-[8px] mt-[16px]">
        <Button type="primary" onClick={handleUpdateStore}>
          Save
        </Button>
        <Button type="primary" onClick={() => router.push(`${pathName}/image`)}>
          Upload Image
        </Button>
        <Button type="primary" onClick={() => router.push(`${pathName}/boss`)}>
          Edit Boss
        </Button>
        <Button onClick={() => router.push("/admin/store/list")}>Cancel</Button>
      </div>
      {contextHolder}
    </div>
  );
}
