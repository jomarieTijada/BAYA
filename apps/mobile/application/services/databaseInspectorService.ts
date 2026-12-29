import { getDatabaseMetadata, getTableList } from '../../data/database/debug/inspectorRepository';
export {
  getTableData, getTableSchema, executeReadOnlyQuery, exportDatabaseAsBytes,
  type DatabaseMetadata, type TableInfo, type PaginatedResult, type TableSchema, type QueryResult,
} from '../../data/database/debug/inspectorRepository';

// Initial display and refresh use the same pair of reads on the existing connection.
export async function inspectDatabase() {
  const [metadata, tables] = await Promise.all([getDatabaseMetadata(), getTableList()]);
  return { metadata, tables };
}
