"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { formatCurrency } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { MenuItem } from "@/lib/types";
import { useToast } from "@/components/ToastProvider";

type MenuFilter = "all" | "available" | "soldout" | "frequent";

export default function MenuManagerPage() {
  const {
    hydrated,
    businessOpen,
    menuItems,
    settings,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleItemAvailability,
    toggleItemFrequent,
  } = useCafeStore();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [available, setAvailable] = useState(true);
  const [isFrequent, setIsFrequent] = useState(false);
  const [formError, setFormError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MenuFilter>("all");
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPrice, setEditPrice] = useState("");

  const isStoreClosed = hydrated && !businessOpen;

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

    const created = addMenuItem({
      name: name.trim(),
      description: description.trim(),
      price: parsedPrice,
      available,
      isFrequent,
    });

    showToast(`Added "${created.name}" to Menu`, {
      detail: formatCurrency(created.price, settings.currencySymbol),
    });
    setName("");
    setDescription("");
    setPrice("");
    setAvailable(true);
    setIsFrequent(false);
  };

  const openEdit = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditDescription(item.description);
    setEditPrice(String(item.price));
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editName.trim()) return;
    const parsed = Number(editPrice);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    const updatedName = editName.trim();
    updateMenuItem(editingItem.id, {
      name: updatedName,
      description: editDescription.trim(),
      price: parsed,
    });
    showToast(`Updated "${updatedName}"`, {
      detail: formatCurrency(parsed, settings.currencySymbol),
    });
    setEditingItem(null);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (filter === "available" && !item.available) return false;
      if (filter === "soldout" && item.available) return false;
      if (filter === "frequent" && !item.isFrequent) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [filter, menuItems, search]);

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

        <div className="grid gap-4 sm:grid-cols-3">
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter menu items..."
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

      {/* Menu Cards */}
      <div key={`menu-filter-${filter}`} className="animate-scene-enter">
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
