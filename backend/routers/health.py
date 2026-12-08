"""System Health router — live PostgreSQL metadata, role verification, and all 13 validation checks."""

from fastapi import APIRouter
from sqlalchemy import text

from backend.utils import clean_rows, translate_db_error
from src.database import check_connection, get_analyst_engine, get_app_engine, get_database_summary

router = APIRouter(prefix="/system-health", tags=["System Health"])


@router.get("")
def get_system_health():
    try:
        app_engine = get_app_engine()
        analyst_engine = get_analyst_engine()

        app_conn = check_connection(app_engine)
        analyst_conn = check_connection(analyst_engine)
        summary = get_database_summary(app_engine)

        with app_engine.connect() as conn:
            # Verify neither runtime role is a superuser
            roles = clean_rows(
                conn.execute(
                    text("""
                        SELECT rolname, rolcanlogin, rolsuper
                        FROM pg_roles
                        WHERE rolname IN ('pharma_app_user', 'pharma_analyst_user', 'pharma_tx_owner', 'pharma_app', 'pharma_analyst')
                        ORDER BY rolname
                    """)
                ).mappings().all()
            )

            constraints = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            CASE c.contype
                                WHEN 'p' THEN 'PRIMARY KEY'
                                WHEN 'f' THEN 'FOREIGN KEY'
                                WHEN 'u' THEN 'UNIQUE'
                                WHEN 'c' THEN 'CHECK'
                                WHEN 'n' THEN 'NOT NULL'
                                ELSE c.contype::TEXT
                            END AS constraint_type,
                            COUNT(*) AS count
                        FROM pg_constraint c
                        JOIN pg_class cl ON cl.oid = c.conrelid
                        JOIN pg_namespace n ON n.oid = cl.relnamespace
                        WHERE n.nspname = 'public'
                        GROUP BY c.contype
                        ORDER BY constraint_type
                    """)
                ).mappings().all()
            )

            triggers_count = int(
                conn.execute(
                    text("""
                        SELECT COUNT(*)
                        FROM pg_trigger t
                        JOIN pg_class cl ON cl.oid = t.tgrelid
                        JOIN pg_namespace n ON n.oid = cl.relnamespace
                        WHERE n.nspname = 'public'
                          AND NOT t.tgisinternal
                    """)
                ).scalar_one()
            )

            secdef_funcs = clean_rows(
                conn.execute(
                    text("""
                        SELECT
                            p.proname AS function_name,
                            r.rolname AS owner_role,
                            r.rolsuper AS owner_is_superuser,
                            p.proconfig AS config
                        FROM pg_proc p
                        JOIN pg_namespace n ON n.oid = p.pronamespace
                        JOIN pg_roles r ON r.oid = p.proowner
                        WHERE n.nspname = 'public' AND p.prosecdef = TRUE
                        ORDER BY p.proname
                    """)
                ).mappings().all()
            )

            table_counts = clean_rows(
                conn.execute(
                    text("""
                        SELECT 'categories' AS table_name, COUNT(*) AS row_count FROM categories
                        UNION ALL SELECT 'manufacturers', COUNT(*) FROM manufacturers
                        UNION ALL SELECT 'suppliers', COUNT(*) FROM suppliers
                        UNION ALL SELECT 'products', COUNT(*) FROM products
                        UNION ALL SELECT 'purchases', COUNT(*) FROM purchases
                        UNION ALL SELECT 'purchase_items', COUNT(*) FROM purchase_items
                        UNION ALL SELECT 'inventory_batches', COUNT(*) FROM inventory_batches
                        UNION ALL SELECT 'sales', COUNT(*) FROM sales
                        UNION ALL SELECT 'sale_items', COUNT(*) FROM sale_items
                        UNION ALL SELECT 'stock_movements', COUNT(*) FROM stock_movements
                        ORDER BY table_name
                    """)
                ).mappings().all()
            )

            views = [
                r[0]
                for r in conn.execute(
                    text("""
                        SELECT table_name
                        FROM information_schema.views
                        WHERE table_schema = 'public'
                        ORDER BY table_name
                    """)
                ).all()
            ]

            indexes = clean_rows(
                conn.execute(
                    text("""
                        SELECT tablename AS table_name, indexname AS index_name
                        FROM pg_indexes
                        WHERE schemaname = 'public'
                        ORDER BY tablename, indexname
                    """)
                ).mappings().all()
            )

            quality_queries = [
                ("Negative inventory batches", "No batch may hold negative physical stock", "SELECT COUNT(*) FROM inventory_batches WHERE quantity_on_hand < 0"),
                ("Stock movement reconciliation", "Batch stock must equal SUM(stock_movements.quantity_change)", "SELECT COUNT(*) FROM vw_stock_reconciliation WHERE discrepancy <> 0"),
                ("Sales without items", "Every sale header must have at least one sale_item", "SELECT COUNT(*) FROM sales s WHERE NOT EXISTS (SELECT 1 FROM sale_items si WHERE si.sale_id = s.sale_id)"),
                ("Purchases without items", "Every purchase header must have at least one purchase_item", "SELECT COUNT(*) FROM purchases pu WHERE NOT EXISTS (SELECT 1 FROM purchase_items pi WHERE pi.purchase_id = pu.purchase_id)"),
                ("Purchase items missing batches", "Every purchase_item must map 1:1 to inventory_batches", "SELECT COUNT(*) FROM purchase_items pi WHERE NOT EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.purchase_item_id = pi.purchase_item_id)"),
                ("Sale items missing movements", "Every sale_item must generate a SALE stock movement", "SELECT COUNT(*) FROM sale_items si WHERE NOT EXISTS (SELECT 1 FROM stock_movements sm WHERE sm.sale_item_id = si.sale_item_id AND sm.movement_type = 'SALE')"),
                ("Mismatched sale movements", "SALE movement batch and signed quantity must match sale_item", "SELECT COUNT(*) FROM stock_movements sm JOIN sale_items si ON sm.sale_item_id = si.sale_item_id WHERE sm.movement_type = 'SALE' AND (sm.quantity_change <> -si.quantity OR sm.batch_id <> si.batch_id)"),
                ("Invalid purchase movements", "Every batch must have one matching PURCHASE movement", "SELECT COUNT(*) FROM inventory_batches ib JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id LEFT JOIN stock_movements sm ON ib.batch_id = sm.batch_id AND sm.movement_type = 'PURCHASE' WHERE sm.movement_id IS NULL OR sm.quantity_change <> pi.quantity"),
                ("Expired inventory sold", "Expired batches must never be allocated to sales", "SELECT COUNT(*) FROM sale_items si JOIN sales s ON si.sale_id = s.sale_id JOIN inventory_batches ib ON si.batch_id = ib.batch_id JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id WHERE pi.expiry_date < (s.sold_at AT TIME ZONE 'Europe/Istanbul')::DATE"),
                ("Historical cost drift", "sale_items.unit_cost must equal originating batch unit_cost", "SELECT COUNT(*) FROM sale_items si JOIN inventory_batches ib ON si.batch_id = ib.batch_id JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id WHERE si.unit_cost <> pi.unit_cost"),
                ("Invalid transaction chronology", "Sales must never occur before inventory acquisition", "SELECT COUNT(*) FROM sale_items si JOIN sales s ON si.sale_id = s.sale_id JOIN inventory_batches ib ON si.batch_id = ib.batch_id JOIN purchase_items pi ON ib.purchase_item_id = pi.purchase_item_id JOIN purchases pu ON pi.purchase_id = pu.purchase_id WHERE s.sold_at < pu.purchased_at"),
            ]

            quality_checks = []
            for label, description, sql in quality_queries:
                violations = int(conn.execute(text(sql)).scalar_one())
                quality_checks.append(
                    {
                        "name": label,
                        "description": description,
                        "violations": violations,
                        "status": "PASS" if violations == 0 else "FAIL",
                    }
                )

            reconciliation_summary = dict(
                conn.execute(
                    text("""
                        SELECT
                            COUNT(*) AS total_batches_checked,
                            COALESCE(SUM(quantity_on_hand), 0) AS total_physical_units,
                            COALESCE(SUM(movement_balance), 0) AS total_movement_units,
                            COUNT(*) FILTER (WHERE discrepancy <> 0) AS discrepant_batches
                        FROM vw_stock_reconciliation
                    """)
                ).mappings().one()
            )

        total_violations = sum(c["violations"] for c in quality_checks)
        total_constraints = sum(int(c["count"]) for c in constraints)

        return {
            "status": "healthy" if total_violations == 0 else "degraded",
            "database": {
                "database_name": app_conn["database_name"],
                "postgresql_version": app_conn["postgresql_version"],
                "timezone": app_conn["timezone"],
                "checked_at": app_conn["connection_time"].isoformat(),
                "operational_role": app_conn["database_user"],
                "sql_lab_role": analyst_conn["database_user"],
            },
            "schema_summary": {
                "tables": int(summary["total_tables"]),
                "views": int(summary["total_views"]),
                "indexes": int(summary["total_indexes"]),
                "constraints": total_constraints,
                "triggers": triggers_count,
                "security_definer_functions": len(secdef_funcs),
            },
            "constraints_by_type": constraints,
            "roles": roles,
            "security_definer_functions": secdef_funcs,
            "table_counts": table_counts,
            "views": views,
            "indexes": indexes,
            "quality_checks": quality_checks,
            "total_violations": total_violations,
            "reconciliation": {k: int(v) for k, v in reconciliation_summary.items()},
        }
    except Exception as exc:
        raise translate_db_error(exc) from exc
