"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Edit3,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { BusinessClosedNotice } from "@/components/BusinessStatusControls";
import { normalizeWhatsAppNumber } from "@/lib/format";
import { useCafeStore } from "@/lib/store";
import type { FavouriteCustomer } from "@/lib/types";
import { useToast } from "@/components/ToastProvider";

export default function FavouritesPage() {
  const {
    hydrated,
    businessOpen,
    favourites,
    settings,
    addFavouriteCustomer,
    updateFavouriteCustomer,
    deleteFavouriteCustomer,
  } = useCafeStore();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [formError, setFormError] = useState("");
  const [search, setSearch] = useState("");

  const [editingFav, setEditingFav] = useState<FavouriteCustomer | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editError, setEditError] = useState("");

  const isStoreClosed = hydrated && !businessOpen;

  const handleAddFavourite = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStoreClosed) return;
    setFormError("");

    const trimmedName = name.trim();
    const trimmedPhone = whatsappNumber.trim();
    if (!trimmedName) {
      setFormError("Please enter the customer's name.");
      return;
    }

  const normalized = trimmedPhone
      ? normalizeWhatsAppNumber(trimmedPhone, settings.defaultCountryCode)
      : "";
    if (trimmedPhone && (!normalized || normalized.length < 10)) {
      setFormError("Please enter a valid 10-digit WhatsApp number (or leave blank).");
      return;
    }

    if (normalized) {
      const duplicate = favourites.find(
        (f) =>
          normalizeWhatsAppNumber(f.whatsappNumber, settings.defaultCountryCode) ===
          normalized
      );
      if (duplicate) {
        setFormError(
          `This WhatsApp number is already saved under "${duplicate.name}".`
        );
        return;
      }
    }

    addFavouriteCustomer({
      name: trimmedName,
      whatsappNumber: trimmedPhone,
    });
    showToast(`Saved "${trimmedName}" to Favourites`, {
      detail: trimmedPhone || "Saved regular customer",
    });
    setName("");
    setWhatsappNumber("");
  };

  const openEdit = (fav: FavouriteCustomer) => {
    setEditingFav(fav);
    setEditName(fav.name);
    setEditPhone(fav.whatsappNumber);
    setEditError("");
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFav) return;
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    if (!trimmedName) {
      setEditError("Name cannot be empty.");
      return;
    }
    if (trimmedPhone) {
      const normalized = normalizeWhatsAppNumber(
        trimmedPhone,
        settings.defaultCountryCode
      );
      if (!normalized || normalized.length < 10) {
        setEditError("Enter a valid WhatsApp number (or leave blank).");
        return;
      }
    }
    updateFavouriteCustomer(editingFav.id, {
      name: trimmedName,
      whatsappNumber: trimmedPhone,
    });
    showToast(`Updated "${trimmedName}"`, {
      detail: trimmedPhone || undefined,
    });
    setEditingFav(null);
  };

  const filteredFavourites = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return favourites;
    return favourites.filter(
      (f) =>
        f.id.toLowerCase().includes(q) ||
      f.name.toLowerCase().includes(q) ||
        f.whatsappNumber.toLowerCase().includes(q)
    );
  }, [favourites, search]);

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4802A]">
          Regular Customers
        </p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#590505]">
          Favourites
        </h1>
        <p className="mt-1 text-xs text-[#6E4B43]">
          Save regular customers&apos; names and WhatsApp numbers so they show up
          as 1-tap suggestions when placing orders. Synced across all devices.
        </p>
      </div>

      {/* Add Favourite Form */}
      {isStoreClosed && (
        <BusinessClosedNotice
          title="Favourites Edits Paused (Business Closed)"
          description="Reopen Business to add, edit, or delete saved regular customers."
        />
      )}
      <form
        onSubmit={handleAddFavourite}
        className={`space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-soft ${
          isStoreClosed ? "opacity-60 pointer-events-none" : ""
        }`}
      >
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-[#D4802A] text-[#D4802A]" />
          <h2 className="text-base font-extrabold text-[#590505]">
            Add Regular Customer
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="fav-customer-name"
              className="mb-1 block text-xs font-bold text-[#2D0A0A]"
            >
              Customer Name
            </label>
            <input
              id="fav-customer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Rahul Verma"
              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
            />
          </div>

          <div>
            <label
              htmlFor="fav-customer-whatsapp"
              className="mb-1 block text-xs font-bold text-[#2D0A0A]"
            >
              WhatsApp Number (Optional)
            </label>
            <input
              id="fav-customer-whatsapp"
              type="tel"
              inputMode="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="e.g., 9876543210 (optional)"
              className="w-full rounded-xl border border-[#E5D1C1] bg-[#FFF9F2] px-3.5 py-2.5 font-mono text-sm text-[#2D0A0A] placeholder:text-[#96736A] focus:border-[#590505] focus:outline-none focus:ring-2 focus:ring-[#590505]/15"
            />
          </div>
        </div>

        {formError && (
          <p
            role="alert"
            className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
          >
            {formError}
          </p>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-[#590505] px-5 py-3 text-sm font-extrabold text-[#FBE5C8] shadow-soft hover:bg-[#3B0202]"
        >
          <Plus className="h-4 w-4 text-[#D4802A]" />
          <span>Save to Favourites</span>
        </button>
      </form>

      {/* Search Favourites */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E4B43]" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search favourite customers by name or WhatsApp number..."
          className="w-full rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] py-3 pl-11 pr-4 text-sm text-[#2D0A0A] placeholder:text-[#96736A] shadow-soft focus:border-[#590505] focus:outline-none"
        />
      </div>

      {/* Saved Favourites List */}
      {filteredFavourites.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5D1C1] bg-[#FFF9F2] p-8 text-center">
          <Star className="mx-auto h-8 w-8 text-[#D4802A]" />
          <p className="mt-2 text-sm font-bold text-[#2D0A0A]">
            {search.trim()
              ? "No matching favourite customers found."
              : "No regular customers saved yet."}
          </p>
          <p className="mt-1 text-xs text-[#6E4B43]">
            Add daily customers above so you can pre-fill their name and WhatsApp
            number with one tap during ordering.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredFavourites.map((fav) => (
            <div
              key={fav.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5D1C1] bg-[#FFF9F2] p-4 shadow-soft"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Star className="h-4 w-4 shrink-0 fill-[#D4802A] text-[#D4802A]" />
                  <span className="rounded-full border border-[#590505]/25 bg-[#590505]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#590505]">
                    {fav.id}
                  </span>
                  <h3 className="truncate text-base font-extrabold text-[#2D0A0A]">
                    {fav.name}
                  </h3>
                </div>
                <p className="mt-1 font-mono text-xs font-semibold text-[#6E4B43]">
                  WA: {fav.whatsappNumber || "Not provided"}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isStoreClosed}
                  onClick={() => {
                    if (!isStoreClosed) openEdit(fav);
                  }}
                  aria-label={`Edit ${fav.name}`}
                  className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-2 text-[#590505] hover:bg-[#FBEADB] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={isStoreClosed}
                  onClick={() => {
                    if (isStoreClosed) return;
                    deleteFavouriteCustomer(fav.id);
                    showToast(`Removed "${fav.name}" from Favourites`, {
                      tone: "info",
                    });
                  }}
                  aria-label={`Delete ${fav.name}`}
                  className="rounded-lg border border-[#E5D1C1] bg-[#FFF9F2] p-2 text-[#EF4444] hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Favourite Modal */}
      {editingFav && (
        <div
          className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#3B0202]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Favourite Customer"
        >
          <form
            onSubmit={saveEdit}
            className="animate-modal-pop w-full max-w-md space-y-4 rounded-3xl border border-[#E5D1C1] bg-[#FFF9F2] p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D1C1] pb-3">
              <h2 className="text-base font-extrabold text-[#590505]">
                Edit Regular Customer
              </h2>
              <button
                type="button"
                onClick={() => setEditingFav(null)}
                className="rounded-lg p-1.5 text-[#6E4B43] hover:bg-[#FBEADB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[#2D0A0A]">
                Customer Name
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
                WhatsApp Number (Optional)
              </label>
              <input
                type="tel"
                inputMode="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                placeholder="e.g., 9876543210 (optional)"
                className="w-full rounded-xl border border-[#E5D1C1] px-3.5 py-2.5 font-mono text-sm focus:border-[#590505] focus:outline-none"
              />
            </div>
            {editError && (
              <p className="rounded-xl border border-[#EF4444]/30 bg-[#FEE2E2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                {editError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingFav(null)}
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
