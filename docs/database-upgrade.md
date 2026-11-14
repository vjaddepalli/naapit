# Database upgrade and recovery — Milestone 2

The real shop database was not modified. Migration, explicit ownership mapping and a complete backup/restore were verified using an isolated fictional MySQL database.

## Back up before upgrading

Stop Spring Boot; leave MySQL running. In PowerShell, from the project root:

```powershell
New-Item -ItemType Directory -Force backups | Out-Null
& 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe' --user=root --password --single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF --result-file=backups/naapit-before-m2.sql naapit
if ($LASTEXITCODE -ne 0) { throw 'Backup failed. Do not upgrade.' }
Get-Item backups/naapit-before-m2.sql | Select-Object Length
```

Enter the password at the prompt. Keep backups private and out of source archives: they may contain customer data. A nonempty dump is necessary, but verify restoration too.

Inspect the target in Workbench:

```sql
SHOW CREATE TABLE naapit.tailoring_orders;
SELECT COUNT(*) AS orders_before FROM naapit.tailoring_orders;
```

Compare the schema with V1. If it differs, reconcile it before baselining. Do not use the baseline flag to suppress an unexplained error.

## Apply the versioned migrations

Flyway is the only runtime schema initializer. V1 creates the original schema on an empty database. V2 uses one MySQL 8 atomic ALTER TABLE to add lifecycle fields without replacing existing columns or rows.

For an existing original database only, set NAAPIT_BASELINE_LEGACY=true for the first boot after backup. The default is false. Flyway records baseline 1 and applies V2 and V3. On an empty database leave the flag unset; all three migrations run. An existing Milestone 1 database with Flyway history needs no baseline flag; V3 runs automatically.

After successful migration, stop the backend, remove the baseline environment flag and restart normally. Check:

```sql
SELECT installed_rank, version, description, success
FROM naapit.flyway_schema_history ORDER BY installed_rank;
SELECT COUNT(*) AS orders_after FROM naapit.tailoring_orders;
```

Before/after counts must match. Existing draft IDs and original values stay unchanged. New order numbers may contain gaps; they are not row counts. Legacy status becomes RECEIVED, version 0, and quoted_price NULL. No old quote or transcript is inferred.

Do not run V2 by hand against the live database, change applied migration files, enable Flyway clean, drop the table or use docker compose down -v.

If startup fails, keep the backup and leave the old application stopped. Inspect Flyway history and the actual schema. Do not automatically repair or baseline past an unexplained failed migration. Restore to a separate database and verify it before changing the application's database URL.

## Restore to a separate database

Create a fresh empty database in Workbench:

```sql
CREATE DATABASE naapit_restore_check CHARACTER SET utf8mb4;
```

From the project root:

```powershell
& 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' --user=root --password --database=naapit_restore_check --execute='source backups/naapit-before-m2.sql'
if ($LASTEXITCODE -ne 0) { throw 'Restore failed.' }
```

The dump command omits --databases, so the selected schema receives the restore. Inspect any other dump for USE or DROP DATABASE statements before importing it. Never restore over the live database as a test.

Compare row counts and original columns before editing any migrated orders:

```sql
SELECT COUNT(*) AS differing_original_rows
FROM naapit_restore_check.tailoring_orders b
LEFT JOIN naapit.tailoring_orders a ON a.draft_id = b.draft_id
WHERE a.draft_id IS NULL
   OR NOT (a.customer <=> b.customer)
   OR NOT (a.garment <=> b.garment)
   OR NOT (a.bust <=> b.bust)
   OR NOT (a.waist <=> b.waist)
   OR NOT (a.shoulder <=> b.shoulder)
   OR NOT (a.length <=> b.length)
   OR NOT (a.advance <=> b.advance)
   OR NOT (a.delivery_date <=> b.delivery_date);
```

The full mysqldump/restore workflow passed on fictional MySQL data on 2026-11-11. All rows in shops, accounts, tailoring_orders, order_payments and flyway_schema_history matched after restoration to a separate database. Verify your own backup before any real upgrade.

## Legacy shop mapping

V3 adds accounts, shops, payments and nullable ownership without deleting original rows. Existing advances become one LEGACY_ADVANCE ledger entry with unknown original time/method. Quote remains unknown when missing. Unmapped rows and their payments remain inaccessible through all tenant APIs.

1. Back up and provision the correct owner using scripts/provision-account.ps1.
2. Review the original rows with the shop owner using a trusted database client. Do not infer ownership from customer names or automatically assign every legacy row.
3. Create a local text file with explicitly approved draft UUIDs, one per line (1–500 per batch). Keep this private.
4. Run the command below from the project root with database environment variables already set.

~~~powershell
./scripts/assign-legacy-orders.ps1 -OwnerEmail 'owner@example.com' -IdsFile 'C:/private/approved-draft-ids.txt'
~~~

The CLI locks the shop and selected rows, assigns their payments and updates numbering in one transaction. Missing/already-assigned IDs abort the batch. Repeating mapping is rejected. Original draft IDs, measurements, advances and due dates remain unchanged. The original global order_number is retained; a shop number is preserved where free or assigned the next free number if a newly created order already uses it. Verify the mapped order and legacy payment after owner sign-in; a second owner must receive 404.

V3 contains multiple MySQL DDL statements, so the entire migration is not transactional. On failure, stop and inspect Flyway history and actual tables before recovery. Do not blindly rerun, clean, repair or baseline to suppress a partial migration. Restore the verified backup to a separate schema and resolve the failure there first.
