import { catalogGroupId, isCatalogGroupId, missingCatalogGroups } from "../../../features/ozipz/utils/recipientGroupCatalog";
import type { OzipzDictionaryItem } from "../../../features/ozipz/types/ozipz.types";
import type { IDictionariesRepository } from "../interfaces";
import { generateId } from "../id-generator";
import { mergeDictionaryUpdates, storedFormKind } from "../dictionary-updates";
import { loadFromStorage, saveToStorage, withStorageRollback } from "./storage";
import type { RegisterMappingSave } from "../../types";
import type { OzipzAction } from "../../../features/ozipz/types/ozipz.types";
import {
  RECIPIENT_GROUP_BUILT_IN_MESSAGE,
  RECIPIENT_GROUP_DELETE_MESSAGE,
  RECIPIENT_GROUP_LOCKED_MESSAGE,
  RECIPIENT_GROUP_TYPE,
  changesRecipientGroupIdentity,
  recipientGroupConflict,
} from "../../../features/ozipz/utils/recipientGroups";

const isRecipientGroupUsed = (id: string): boolean =>
  loadFromStorage<OzipzAction[]>("actions", []).some((action) => action.recipientGroupIds?.includes(id));

export class FallbackDictionariesRepository implements IDictionariesRepository {
  async getDictionaryItems(): Promise<OzipzDictionaryItem[]> {
    const raw = loadFromStorage<OzipzDictionaryItem[]>("dictionaries", []);
    const result = raw.filter(
      (d) => d.dictType !== "topic" && d.dictType !== "tematyki" && !d.id.startsWith("dict-jrw-") && d.code !== "9010" && d.code !== "070"
    );
    const now = new Date().toISOString();
    result.push(...missingCatalogGroups(result).map((group): OzipzDictionaryItem => ({
      id: catalogGroupId(group), dictType: RECIPIENT_GROUP_TYPE, code: group.code, label: group.label, description: group.description,
      isSystem: true, createdAt: now, updatedAt: now,
    })));
    if (result.length !== raw.length || result.some((item, index) => item !== raw[index])) {
      saveToStorage("dictionaries", result);
    }
    return result;
  }

  async addDictionaryItem(item: Omit<OzipzDictionaryItem, "id" | "createdAt" | "updatedAt">): Promise<OzipzDictionaryItem> {
    const list = await this.getDictionaryItems();
    if (list.some((entry) => entry.dictType === item.dictType && entry.code === item.code)) {
      throw new Error("Pozycja słownika o tym typie i kodzie już istnieje.");
    }
    if (item.dictType === RECIPIENT_GROUP_TYPE) {
      const conflict = recipientGroupConflict(list, item);
      if (conflict) throw new Error(conflict);
    }
    const id = generateId("dict");
    const now = new Date().toISOString();
    const created: OzipzDictionaryItem = { ...item, formKind: storedFormKind(item), id, createdAt: now, updatedAt: now };
    saveToStorage("dictionaries", [...list, created]);
    return created;
  }

  async updateDictionaryItem(id: string, updates: Partial<OzipzDictionaryItem>): Promise<void> {
    const list = await this.getDictionaryItems();
    const current = list.find((entry) => entry.id === id);
    if (!current) return;
    const updated = mergeDictionaryUpdates(current, updates);
    if ((updated.dictType !== current.dictType || updated.code !== current.code) &&
        list.some((entry) => entry.id !== id && entry.dictType === updated.dictType && entry.code === updated.code)) {
      throw new Error("Pozycja słownika o tym typie i kodzie już istnieje.");
    }
    if (isCatalogGroupId(id) && changesRecipientGroupIdentity(current, updated)) throw new Error(RECIPIENT_GROUP_BUILT_IN_MESSAGE);
    if (current.dictType === RECIPIENT_GROUP_TYPE || updated.dictType === RECIPIENT_GROUP_TYPE) {
      const conflict = recipientGroupConflict(list, { id, label: updated.label, code: updated.code });
      if (conflict && updated.dictType === RECIPIENT_GROUP_TYPE) throw new Error(conflict);
      if (current.dictType === RECIPIENT_GROUP_TYPE && changesRecipientGroupIdentity(current, updated) && isRecipientGroupUsed(id)) {
        throw new Error(RECIPIENT_GROUP_LOCKED_MESSAGE);
      }
    }
    const mappingFollows = current.dictType === "activityType" && updated.dictType === "activityType" && current.code !== updated.code &&
      !list.some((d) => d.dictType === "register_mapping" && d.code === updated.code);
    saveToStorage("dictionaries", list.map((d) => {
      if (d.id === id) return updated;
      // Konfiguracja rejestrów urzędowych wskazuje formę po kodzie.
      return mappingFollows && d.dictType === "register_mapping" && d.code === current.code
        ? { ...d, code: updated.code, label: updated.code, updatedAt: updated.updatedAt }
        : d;
    }));
  }

  async deleteDictionaryItem(id: string): Promise<void> {
    const list = await this.getDictionaryItems();
    const item = list.find((d) => d.id === id);
    if (item?.isSystem) return;
    if (item?.dictType === RECIPIENT_GROUP_TYPE && isRecipientGroupUsed(id)) throw new Error(RECIPIENT_GROUP_DELETE_MESSAGE);
    saveToStorage("dictionaries", list.filter((d) => d.id !== id));
  }

  async saveRegisterMappings(mappings: RegisterMappingSave[]): Promise<OzipzDictionaryItem[]> {
    return withStorageRollback(["dictionaries"], async () => {
      const items = await this.getDictionaryItems();
      const byCode = new Map(items.filter((item) => item.dictType === "register_mapping").map((item) => [item.code, item]));
      const now = new Date().toISOString();
      const additions = new Map<string, OzipzDictionaryItem>();
      for (const mapping of mappings) {
        const description = JSON.stringify(mapping.registers);
        const existing = byCode.get(mapping.activityType);
        if (existing) {
          const updated = { ...existing, description, updatedAt: now };
          byCode.set(mapping.activityType, updated);
          if (additions.has(mapping.activityType)) additions.set(mapping.activityType, updated);
        } else {
          const created: OzipzDictionaryItem = {
            id: generateId("dict"), dictType: "register_mapping", code: mapping.activityType,
            label: mapping.activityType, description, isSystem: false, createdAt: now, updatedAt: now,
          };
          byCode.set(mapping.activityType, created);
          additions.set(mapping.activityType, created);
        }
      }
      const next = [...items.map((item) => item.dictType === "register_mapping" ? byCode.get(item.code)! : item), ...additions.values()];
      saveToStorage("dictionaries", next);
      return next;
    });
  }
}
