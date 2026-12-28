"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { formatCurrency } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { MenuItem } from "@/lib/types";
import { useToast } from "@/components/ToastProvider";

type MenuFilter = "all" | "available" | "soldout" | "frequent";

const CREATE_CATEGORY_SENTINEL = "__new_category__";
const UNCATEGORIZED_FILTER = "__uncategorized__";

interface CategorySelectFieldProps {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  newCategoryText: string;
  onNewCategoryTextChange: (value: string) => void;
  categories: string[];
}

function CategorySelectField({
  id,
  label = "Category",
  value,
  onChange,
  newCategoryText,
  onNewCategoryTextChange,
  categories,
}: CategorySelectFieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-bold text-[#2D0A0A]"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3 py-2.5 text-sm text-[#2D0A0A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
      >
        <option value="">Uncategorized</option>
        {categories.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
        <option value={CREATE_CATEGORY_SENTINEL}>
          + Create new category...
        </option>
      </select>
      {value === CREATE_CATEGORY_SENTINEL && (
        <input
          type="text"
          value={newCategoryText}
          onChange={(e) => onNewCategoryTextChange(e.target.value)}
          placeholder="Type new category name..."
          aria-label="New category name"
          className="mt-2 w-full rounded-xl border border-[#D4802A] bg-[#FFF9F2] px-3 py-2 text-xs font-semibold text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
        />
      )}
    </div>
  );
}

export default function MenuManagerPage() {
  const {
    hydrated,
    businessOpen,
    menuItems,
    menuCategories,
    settings,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    addMenuCategory,
    renameMenuCategory,
    deleteMenuCategory,
    toggleItemAvailability,
    toggleItemFrequent,
  } = useCafeStore();
  const { showToast } = useToast();

  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [renamingCategory, setRenamingCategory] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [newInlineCategory, setNewInlineCategory] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [available, setAvailable] = useState(true);
  const [isFrequent, setIsFrequent] = useState(false);
  const [formError, setFormError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MenuFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editInlineCategory, setEditInlineCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPrice, setEditPrice] = useState("");

  const isStoreClosed = hydrated && !businessOpen;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    let uncategorizedCount = 0;
    for (const item of menuItems) {
      const cat = (item.category || "").trim();
      if (!cat) {
        uncategorizedCount += 1;
      } else {
        const key = cat.toLowerCase();
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    return { byLowerKey: counts, uncategorized: uncategorizedCount };
  }, [menuItems]);

  const activeCategoryFilter = useMemo(() => {
    if (
      categoryFilter === "all" ||
      categoryFilter === UNCATEGORIZED_FILTER
    ) {
      return categoryFilter;
    }
    return menuCategories.some(
      (c) => c.toLowerCase() === categoryFilter.toLowerCase()
    )
      ? categoryFilter
      : "all";
  }, [categoryFilter, menuCategories]);

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStoreClosed) return;
    setCategoryError("");
    const res = addMenuCategory(newCategoryName);
    if (!res.ok) {
      setCategoryError(res.error || "Could not create category.");
      return;
    }
    showToast(`Created category "${res.category}"`);
    if (res.category && !category) {
      setCategory(res.category);
    }
    setNewCategoryName("");
  };

  const handleCommitRename = (oldName: string) => {
    if (isStoreClosed) return;
    const res = renameMenuCategory(oldName, renameText);
    if (!res.ok) {
      showToast(res.error || "Invalid category name", { tone: "error" });
      return;
    }
    const cleanNext = renameText.trim();
    if (
      activeCategoryFilter.toLowerCase() === oldName.toLowerCase() &&
      cleanNext
    ) {
      setCategoryFilter(cleanNext);
    }
    showToast(`Renamed "${oldName}" to "${cleanNext}"`, { tone: "info" });
    setRenamingCategory(null);
    setRenameText("");
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStoreClosed) return;
    setFormError("");
    if (!name.trim()) {
      setFormError("Please enter the dish name.");
      return;
    }
    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setFormError("Please enter a valid price.");
      return;
    }
    const resolvedCategory =
      category === CREATE_CATEGORY_SENTINEL
        ? newInlineCategory.trim()
        : category.trim();
    if (category === CREATE_CATEGORY_SENTINEL && !resolvedCategory) {
      setFormError("Please enter a name for the new category.");
      return;
    }

    const created = addMenuItem({
      name: name.trim(),
      description: description.trim(),
      category: resolvedCategory,
      price: parsedPrice,
      available,
      isFrequent,
    });

    showToast(`Added "${created.name}" to Menu`, {
      detail: [
        created.category || "Uncategorized",
        formatCurrency(created.price, settings.currencySymbol),
      ].join(" • "),
    });
    setName("");
    setDescription("");
    setPrice("");
    setNewInlineCategory("");
    if (resolvedCategory) setCategory(resolvedCategory);
    setAvailable(true);
    setIsFrequent(false);
  };

  const openEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditCategory((item.category || "").trim());
    setEditInlineCategory("");
    setEditDescription(item.description);
    setEditPrice(String(item.price));
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editName.trim()) return;
    const parsed = Number(editPrice);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    const resolvedCategory =
      editCategory === CREATE_CATEGORY_SENTINEL
        ? editInlineCategory.trim()
        : editCategory.trim();
    if (editCategory === CREATE_CATEGORY_SENTINEL && !resolvedCategory) {
      showToast("Please type a category name or choose an existing one", {
        tone: "error",
      });
      return;
    }

    const updatedName = editName.trim();
    updateMenuItem(editingItem.id, {
      name: updatedName,
      description: editDescription.trim(),
      category: resolvedCategory,
      price: parsed,
    });
    showToast(`Updated "${updatedName}"`, {
      detail: [
        resolvedCategory || "Uncategorized",
        formatCurrency(parsed, settings.currencySymbol),
      ].join(" • "),
    });
    setEditingItem(null);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (filter === "available" && !item.available) return false;
      if (filter === "soldout" && item.available) return false;
      if (filter === "frequent" && !item.isFrequent) return false;

      const itemCat = (item.category || "").trim();
      if (activeCategoryFilter === UNCATEGORIZED_FILTER) {
        if (itemCat) return false;
      } else if (activeCategoryFilter !== "all") {
        if (itemCat.toLowerCase() !== activeCategoryFilter.toLowerCase()) {
          return false;
        }
      }

      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        itemCat.toLowerCase().includes(q)
      );
    });
  }, [activeCategoryFilter, filter, menuItems, search]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
          Menu Setup &amp; Frequent Items
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
          Menu Manager
        </h1>
      </div>

      {isStoreClosed && (
        <BusinessClosedNotice
          title="Menu Edits Paused (Business Closed)"
          description="Reopen Business to add dishes, toggle availability, or sync catalog changes."
        />
      )}

      {/* Menu Categories Section (Create, Rename, Delete & Quick Filter) */}
      <section
        className={`rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft space-y-4 ${
          isStoreClosed ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-[#D4802A]" />
            <h2 className="text-base font-extrabold text-[#590505]">
              Menu Categories
            </h2>
          </div>
          <span className="rounded-full border border-[#E5D1C1] bg-[#FAF2EA] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#6E4B43]">
            {menuCategories.length}{" "}
            {menuCategories.length === 1 ? "category" : "categories"}
          </span>
        </div>

        <form onSubmit={handleCreateCategory} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => {
              setNewCategoryName(e.target.value);
              if (categoryError) setCategoryError("");
            }}
            placeholder="Make a category (e.g., Tea & Coffee, Snacks, Momos, Combos)..."
            aria-label="New menu category name"
            className="min-w-0 flex-1 rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2.5 text-xs font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
          >
            <FolderPlus className="h-4 w-4 text-[#D4802A]" />
            <span>Create Category</span>
          </button>
        </form>

        {categoryError && (
          <p className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
            {categoryError}
          </p>
        )}

        {menuCategories.length === 0 ? (
          <p className="text-xs text-[#6E4B43]">
            No categories created yet. Create one above to organize your menu items.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {menuCategories.map((cat) => {
              const count = categoryCounts.byLowerKey[cat.toLowerCase()] || 0;
              const isSelected =
                activeCategoryFilter.toLowerCase() === cat.toLowerCase();
              const isRenaming = renamingCategory === cat;

              if (isRenaming) {
                return (
                  <div
                    key={cat}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#590505] bg-[#FAF2EA] px-2.5 py-1.5"
                  >
                    <input
                      type="text"
                      value={renameText}
                      onChange={(e) => setRenameText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleCommitRename(cat);
                        } else if (e.key === "Escape") {
                          setRenamingCategory(null);
                        }
                      }}
                      autoFocus
                      aria-label={`Rename category ${cat}`}
                      className="w-32 rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] px-2 py-1 text-xs font-bold text-[#2D0A0A] focus:border-[#590505] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleCommitRename(cat)}
                      aria-label={`Save rename for ${cat}`}
                      className="rounded-lg bg-[#0B5C45] p-1 text-[#FBE5C8] hover:bg-[#084433]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingCategory(null)}
                      aria-label="Cancel rename"
                      className="rounded-lg p-1 text-[#6E4B43] hover:bg-[#E5D1C1]/50"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={cat}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    isSelected
                      ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                      : "border-[#E5D1C1] bg-[#FAF2EA] text-[#590505]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCategoryFilter((curr) =>
                        curr.toLowerCase() === cat.toLowerCase() ? "all" : cat
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-1 text-left"
                  >
                    <span>{cat}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                        isSelected
                          ? "bg-[#3B0202] text-[#FBE5C8]"
                          : "bg-[#FFF9F2] text-[#6E4B43]"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingCategory(cat);
                      setRenameText(cat);
                    }}
                    aria-label={`Rename ${cat} category`}
                    className={`rounded-md p-1 transition-colors ${
                      isSelected
                        ? "text-[#FBE5C8]/80 hover:bg-[#3B0202] hover:text-[#FBE5C8]"
                        : "text-[#6E4B43] hover:bg-[#E5D1C1]/60 hover:text-[#590505]"
                    }`}
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteMenuCategory(cat);
                      if (
                        activeCategoryFilter.toLowerCase() === cat.toLowerCase()
                      ) {
                        setCategoryFilter("all");
                      }
                      showToast(
                        `Deleted category "${cat}" (items moved to Uncategorized)`,
                        { tone: "info" }
                      );
                    }}
                    aria-label={`Delete ${cat} category`}
                    className={`rounded-md p-1 transition-colors ${
                      isSelected
                        ? "text-[#FBE5C8]/80 hover:bg-[#3B0202] hover:text-[#FEE2E2]"
                        : "text-[#EF4444]/80 hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                    }`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Dish Form */}
      <form
        onSubmit={handleAddItem}
        className={`rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft space-y-4 ${
          isStoreClosed ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <h2 className="text-base font-extrabold text-[#590505]">
          Add Dish to Menu
        </h2>

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="dish-name"
              className="mb-1 block text-xs font-bold text-[#2D0A0A]"
            >
              Dish Name
            </label>
            <input
              id="dish-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Veg Manchurian, Masala Chai"
              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
            />
          </div>
          <CategorySelectField
            id="dish-category"
            value={category}
            onChange={setCategory}
            newCategoryText={newInlineCategory}
            onNewCategoryTextChange={setNewInlineCategory}
            categories={menuCategories}
          />
          <div>
            <label
              htmlFor="dish-price"
              className="mb-1 block text-xs font-bold text-[#2D0A0A]"
            >
              Price ({settings.currencySymbol})
            </label>
            <input
              id="dish-price"
              type="number"
              min="0"
              step="0.5"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g., 120"
              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 font-mono text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="dish-description"
            className="mb-1 block text-xs font-bold text-[#2D0A0A]"
          >
            Description
          </label>
          <input
            id="dish-description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description of the dish..."
            className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5D1C1] bg-[#FBEADB] px-3.5 py-2 text-xs font-bold text-[#2D0A0A]">
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
              className="h-4 w-4 accent-[#590505]"
            />
            <span>Available Immediately</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D4802A]/40 bg-[#FDECD7]/60 px-3.5 py-2 text-xs font-bold text-[#590505]">
            <input
              type="checkbox"
              checked={isFrequent}
              onChange={(e) => setIsFrequent(e.target.checked)}
              className="h-4 w-4 accent-[#590505]"
            />
            <Sparkles className="h-3.5 w-3.5 text-[#D4802A]" />
            <span>Mark as Frequent Order (Recommended in New Order)</span>
          </label>
        </div>

        {formError && (
          <p className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
            {formError}
          </p>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-5 py-3 text-sm font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
        >
          <Plus className="h-4 w-4 text-[#D4802A]" />
          <span>Add Item to Menu</span>
        </button>
      </form>

      {/* Filter & Search Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter menu items or categories..."
              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] py-2.5 pl-10 pr-4 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${menuItems.length})`],
                ["available", "Available"],
                ["soldout", "Sold Out"],
                ["frequent", "Frequent"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold transition-colors ${
                  filter === key
                    ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                    : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {(menuCategories.length > 0 || categoryCounts.uncategorized > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter("all")}
              className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                activeCategoryFilter === "all"
                  ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                  : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
              }`}
            >
              All Categories
            </button>
            {menuCategories.map((cat) => {
              const isSelected =
                activeCategoryFilter.toLowerCase() === cat.toLowerCase();
              const count = categoryCounts.byLowerKey[cat.toLowerCase()] || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                    isSelected
                      ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                      : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
            {categoryCounts.uncategorized > 0 && (
              <button
                type="button"
                onClick={() => setCategoryFilter(UNCATEGORIZED_FILTER)}
                className={`rounded-full border px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                  activeCategoryFilter === UNCATEGORIZED_FILTER
                    ? "border-[#590505] bg-[#590505] text-[#FBE5C8]"
                    : "border-[#E5D1C1] bg-[#FFF9F2] text-[#6E4B43] hover:text-[#590505]"
                }`}
              >
                Uncategorized ({categoryCounts.uncategorized})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Menu Cards */}
      <div key={`menu-filter-${filter}-${activeCategoryFilter}`} className="animate-scene-enter">
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
          <p className="text-sm font-bold text-[#2D0A0A]">No menu items found</p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Add a dish above or change your filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 shadow-soft transition-colors ${
                item.available
                  ? "border-[#E5D1C1] bg-[#FFF9F2]"
                  : "border-[#E5D1C1] bg-[#F2DFCF]/70 opacity-85"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-base font-extrabold ${
                        item.available
                          ? "text-[#2D0A0A]"
                          : "text-[#6E4B43] line-through"
                      }`}
                    >
                      {item.name}
                    </h3>
                    <span className="inline-flex items-center rounded-full border border-[#590505]/25 bg-[#590505]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#590505]">
                      {item.id}
                    </span>
                    {item.category && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#E5D1C1] bg-[#FAF2EA] px-2 py-0.5 font-mono text-[10px] font-bold text-[#6E4B43]">
                        <Tag className="h-2.5 w-2.5 text-[#D4802A]" />
                        {item.category}
                      </span>
                    )}
                    {item.isFrequent && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#D4802A]/50 bg-[#FDECD7] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#590505]">
                        <Sparkles className="h-2.5 w-2.5 text-[#D4802A]" />
                        Frequent
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#6E4B43]">
                    {item.description || "No description"}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-base font-extrabold text-[#590505]">
                  {formatCurrency(item.price, settings.currencySymbol)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5D1C1]/80 pt-3">
                {/* Available / Sold Out Toggle */}
                <button
                  type="button"
                  disabled={isStoreClosed}
                  onClick={() => {
                    if (isStoreClosed) return;
                    toggleItemAvailability(item.id);
                    showToast(
                      item.available
                        ? `"${item.name}" marked Sold Out`
                        : `"${item.name}" marked Available`,
                      { tone: item.available ? "info" : "success" }
                    );
                  }}
                  role="switch"
                  aria-checked={item.available}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    item.available
                      ? "border-[#10B981]/40 bg-[#E8F6EF] text-[#0B5C45]"
                      : "border-[#EF4444]/30 bg-[#FEE2E2] text-[#B91C1C]"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      item.available ? "bg-[#10B981]" : "bg-[#EF4444]"
                    }`}
                  />
                  <span>{item.available ? "Available" : "Sold Out"}</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isStoreClosed}
                    onClick={() => {
                      if (isStoreClosed) return;
                      toggleItemFrequent(item.id);
                      showToast(
                        item.isFrequent
                          ? `Removed "${item.name}" from Frequent`
                          : `Marked "${item.name}" as Frequent`,
                        { tone: "info" }
                      );
                    }}
                    title="Toggle Frequent Order"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      item.isFrequent
                        ? "border-[#D4802A] bg-[#FDECD7] text-[#590505]"
                        : "border-[#E5D1C1] bg-[#FBEADB] text-[#6E4B43] hover:text-[#590505]"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{item.isFrequent ? "Frequent" : "Mark Frequent"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isStoreClosed}
                    onClick={() => {
                      if (!isStoreClosed) openEdit(item);
                    }}
                    aria-label={`Edit ${item.name}`}
                    className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-1.5 text-[#590505] hover:bg-[#FBEADB] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isStoreClosed}
                    onClick={() => {
                      if (isStoreClosed) return;
                      deleteMenuItem(item.id);
                      showToast(`Deleted "${item.name}" from Menu`, {
                        tone: "info",
                      });
                    }}
                    aria-label={`Delete ${item.name}`}
                    className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-1.5 text-[#EF4444] hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Edit Item Modal */}
      {editingItem && (
        <div
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#3B0202]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Menu Item"
        >
          <form
            onSubmit={saveEdit}
            className="animate-modal-pop w-full max-w-md space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D1C1] pb-3">
              <h2 className="text-base font-extrabold text-[#590505]">
                Edit Menu Item
              </h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-[#6E4B43] hover:bg-[#FBEADB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Dish Name
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
            <CategorySelectField
              id="edit-dish-category"
              value={editCategory}
              onChange={setEditCategory}
              newCategoryText={editInlineCategory}
              onNewCategoryTextChange={setEditInlineCategory}
              categories={menuCategories}
            />
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Price ({settings.currencySymbol})
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Description
              </label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-[#E5D1C1] px-4 py-2 text-xs font-bold text-[#6E4B43]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#590505] px-4 py-2 text-xs font-extrabold text-[#FBE5C8]"
              >
                <Check className="h-3.5 w-3.5 text-[#D4802A]" />
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
