import { isCatalogGroupId } from "../../../features/ozipz/utils/recipientGroupCatalog";
import type { OzipzDictionaryItem } from "../../../features/ozipz/types/ozipz.types";
import type { ISqlDatabase, DictionarySqlRow, RegisterMappingSave } from "../../types";
import { Mappers } from "../../mappers";
import type { IDictionariesRepository } from "../interfaces";
import { generateId } from "../id-generator";
import { mergeDictionaryUpdates, storedFormKind } from "../dictionary-updates";
import {
  RECIPIENT_GROUP_BUILT_IN_MESSAGE,
  RECIPIENT_GROUP_DELETE_MESSAGE,
  RECIPIENT_GROUP_LOCKED_MESSAGE,
  RECIPIENT_GROUP_TYPE,
  changesRecipientGroupIdentity,
  recipientGroupConflict,
} from "../../../features/ozipz/utils/recipientGroups";

export class SqliteDictionariesRepository implements IDictionariesRepository {
  constructor(private readonly db: ISqlDatabase) {}

  async getDictionaryItems(): Promise<OzipzDictionaryItem[]> {
    const rows = await this.db.select<DictionarySqlRow[]>("SELECT * FROM ozipz_dictionaries ORDER BY dict_type ASC, label ASC");
    return rows.map(Mappers.toDictionary);
  }

  async addDictionaryItem(item: Omit<OzipzDictionaryItem, "id" | "createdAt" | "updatedAt">): Promise<OzipzDictionaryItem> {
    if (item.dictType === RECIPIENT_GROUP_TYPE) {
      const conflict = recipientGroupConflict(await this.getDictionaryItems(), item);
      if (conflict) throw new Error(conflict);
    }
    const id = generateId("dict");
    const now = new Date().toISOString();
    const newItem: OzipzDictionaryItem = { ...item, formKind: storedFormKind(item), id, createdAt: now, updatedAt: now };
    await this.db.execute(
      "INSERT INTO ozipz_dictionaries (id, dict_type, code, label, description, postal_code, kind, gis_category, form_kind, is_system, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
      [newItem.id, newItem.dictType, newItem.code, newItem.label, newItem.description || null, newItem.postalCode || null, newItem.kind || null, newItem.gisCategory || null, newItem.formKind || null, newItem.isSystem ? 1 : 0, newItem.createdAt, newItem.updatedAt]
    );
    return newItem;
  }

  async updateDictionaryItem(id: string, updates: Partial<OzipzDictionaryItem>): Promise<void> {
    const current = (await this.getDictionaryItems()).find((d) => d.id === id);
    if (!current) return;
    const merged = mergeDictionaryUpdates(current, updates);
    if (isCatalogGroupId(id) && changesRecipientGroupIdentity(current, merged)) throw new Error(RECIPIENT_GROUP_BUILT_IN_MESSAGE);
    if (current.dictType === RECIPIENT_GROUP_TYPE || merged.dictType === RECIPIENT_GROUP_TYPE) {
      const conflict = recipientGroupConflict(await this.getDictionaryItems(), { id, label: merged.label, code: merged.code });
      if (conflict && merged.dictType === RECIPIENT_GROUP_TYPE) throw new Error(conflict);
      if (current.dictType === RECIPIENT_GROUP_TYPE && changesRecipientGroupIdentity(current, merged) && await this.isRecipientGroupUsed(id)) {
        throw new Error(RECIPIENT_GROUP_LOCKED_MESSAGE);
      }
    }
    await this.db.execute(
      "UPDATE ozipz_dictionaries SET dict_type = $1, code = $2, label = $3, description = $4, postal_code = $5, kind = $6, gis_category = $7, form_kind = $8, is_system = $9, updated_at = $10 WHERE id = $11",
      [merged.dictType, merged.code, merged.label, merged.description || null, merged.postalCode || null, merged.kind || null, merged.gisCategory || null, merged.formKind || null, merged.isSystem ? 1 : 0, merged.updatedAt, id]
    );
    if (current.dictType === "activityType" && merged.dictType === "activityType" && current.code !== merged.code) {
      // Konfiguracja rejestrów urzędowych wskazuje formę po kodzie.
      await this.db.execute(
        "UPDATE ozipz_dictionaries SET code = $1, label = $2, updated_at = $3 WHERE dict_type = 'register_mapping' AND code = $4 AND NOT EXISTS (SELECT 1 FROM ozipz_dictionaries WHERE dict_type = 'register_mapping' AND code = $5)",
        [merged.code, merged.code, merged.updatedAt, current.code, merged.code]
      );
    }
  }

  /** Czy jakiekolwiek działanie wskazuje tę grupę odbiorców (to samo sprawdza wyzwalacz w bazie). */
  private async isRecipientGroupUsed(id: string): Promise<boolean> {
    const rows = await this.db.select<Array<{ used: number }>>(
      "SELECT EXISTS (SELECT 1 FROM ozipz_actions a, json_each(a.recipient_group_ids) j WHERE j.value = $1) AS used",
      [id]
    );
    return Boolean(rows[0]?.used);
  }

  async deleteDictionaryItem(id: string): Promise<void> {
    const current = (await this.getDictionaryItems()).find((d) => d.id === id);
    if (current?.dictType === RECIPIENT_GROUP_TYPE && await this.isRecipientGroupUsed(id)) {
      throw new Error(RECIPIENT_GROUP_DELETE_MESSAGE);
    }
    await this.db.execute("DELETE FROM ozipz_dictionaries WHERE id = $1 AND is_system = 0", [id]);
  }

  async saveRegisterMappings(mappings: RegisterMappingSave[]): Promise<OzipzDictionaryItem[]> {
    await this.db.execute("BEGIN TRANSACTION;");
    try {
      const existing = new Map(
        (await this.getDictionaryItems())
          .filter((item) => item.dictType === "register_mapping")
          .map((item) => [item.code, item.id])
      );
      const now = new Date().toISOString();
      for (const mapping of mappings) {
        const description = JSON.stringify(mapping.registers);
        const id = existing.get(mapping.activityType);
        if (id) {
          await this.db.execute(
            "UPDATE ozipz_dictionaries SET description = $1, updated_at = $2 WHERE id = $3",
            [description, now, id]
          );
        } else {
          const id = generateId("dict");
          await this.db.execute(
            "INSERT INTO ozipz_dictionaries (id, dict_type, code, label, description, is_system, created_at, updated_at) VALUES ($1, 'register_mapping', $2, $3, $4, 0, $5, $6)",
            [id, mapping.activityType, mapping.activityType, description, now, now]
          );
          existing.set(mapping.activityType, id);
        }
      }
      const items = await this.getDictionaryItems();
      await this.db.execute("COMMIT;");
      return items;
    } catch (error) {
      await this.db.execute("ROLLBACK;");
      throw error;
    }
  }
}
