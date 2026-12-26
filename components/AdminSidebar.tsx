"use client";
import type { MenuProps } from "antd";
import { Menu } from "antd";
import { useRouter } from "next/navigation";
import { useAdminMenuKey } from "@/hooks";

type MenuItem = Required<MenuProps>["items"][number];

const ITEMS: MenuItem[] = [
  {
    key: "store-management",
    label: "Store Management",
    type: "group",
    children: [
      { key: "store-create", label: "Store Create" },
      { key: "store-list", label: "Store List" },
      { key: "store-drafts", label: "Draft Stores" },
      { key: "store-batch", label: "Batch Stores" },
      { key: "store-analytics", label: "Store Analytics" },
      { key: "store-feedback", label: "Sold Feedback" },
      { key: "store-sources", label: "刊登來源" },
    ],
  },
  {
    key: "user-management",
    label: "User Management",
    type: "group",
    children: [
      { key: "user-list", label: "User List" },
      { key: "buyer-profiles", label: "Buyer Profiles" },
    ],
  },
];

export default function AdminSidebar() {
  const router = useRouter();
  const menuKey = useAdminMenuKey();
  const handleMenuClick: MenuProps["onClick"] = (e) => {
    switch (e.key) {
      case "store-create":
        router.push("/admin/store/create");
        break;
      case "store-list":
        router.push("/admin/store/list");
        break;
      case "store-drafts":
        router.push("/admin/store/drafts");
        break;
      case "store-batch":
        router.push("/admin/store/batch");
        break;
      case "store-analytics":
        router.push("/admin/store/analytics");
        break;
      case "store-feedback":
        router.push("/admin/store/feedback");
        break;
      case "store-sources":
        router.push("/admin/store/sources");
        break;
      case "user-list":
        router.push("/admin/users");
        break;
      case "buyer-profiles":
        router.push("/admin/buyer-profiles");
        break;
    }
  };

  return (
    <Menu
      onClick={handleMenuClick}
      style={{ width: 256 }}
      defaultSelectedKeys={[menuKey]}
      mode="inline"
      items={ITEMS}
    />
  );
}
