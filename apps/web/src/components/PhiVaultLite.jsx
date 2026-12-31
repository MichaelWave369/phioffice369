import { useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCopy, Database, Download, FolderLock, RefreshCw, Search, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import { createProjectManifest } from '@phioffice369/core';
import { createCompleteWorkspaceBackup, readTransactionalWorkspace, restoreCompleteWorkspaceBackup, restoreBackupFileCopiesToIndexedDb } from '../lib/transactionalWorkspace.js';
import { isIndexedDbAvailable } from '../lib/indexedDbStorageAdapter.js';
import { normalizeProjectFolder, parseTagInput, writeArtifactMetadata } from '../lib/localArtifactMetadata.js';
import {
  buildExportTimeline,
  filterArtifacts,
  formatExportTime,
  groupArtifactsByApp,
  scanContinuityArtifacts,
  storedDraftToArtifact,
  uniqueArtifactValues,
} from '../lib/localArtifactRegistry.js';
import { createAsyncArtifactRegistryStatus, scanContinuityArtifactsAsync } from '../lib/localArtifactRegistryAsync.js';
import {
  createArtifactRegistryParityReport,
  getArtifactRegistryParityProblemIds,
  summarizeArtifactRegistryParity,
} from '../lib/artifactRegistryParity.js';
import { createVaultScanSwitchReport, summarizeVaultScanSwitchReport } from '../lib/vaultScanSwitchGate.js';
import {
  createVaultVisibleScanPolicy,
  selectVisibleVaultArtifacts,
  summarizeVaultVisibleScanPolicy,
  VAULT_SCAN_SOURCE_ASYNC,
  VAULT_SCAN_SOURCE_SYNC,
} from '../lib/vaultVisibleScanPolicy.js';
import {
  createVaultScanSourcePreference,
  getRequestedVaultScanSource,
  resetVaultScanSourcePreference,
  storeVaultScanSourcePreference,
} from '../lib/vaultScanSourcePreference.js';
import { getStorageStatus, getStorageStatusMessage } from '../lib/storageDiagnostics.js';
import { createBrowserStorageAdapter } from '../lib/storageAdapters.js';
import { createStorageMigrationPlan, migrateStorage, summarizeMigrationPlan } from '../lib/storageMigration.js';
import { createStorageMigrationReport, getMigrationConflictKeys } from '../lib/storageMigrationReports.js';
import { getVerificationProblemKeys, verifyStorageMigration } from '../lib/storageMigrationVerify.js';
import { createWorkspaceAsyncStatus } from '../lib/workspaceStorageAsync.js';
import {
  clearStorageBackendPreference,
  createIndexedDbPilotPreference,
  createStorageBackendPreference,
  createStoragePreferenceStatus,
  createStorageReadinessReport,
  writeStorageBackendPreference,
} from '../lib/storageReadinessGate.js';
import { createVaultImportPreviewFromFile, applyVaultImportPreviewState } from '../lib/vaultImportValidation.js';
import { scanRecentWorkspaces } from '../lib/recentWorkspaces.js';
import { changeTransactionalFile, changeWorkspaceFile, migrateWorkspaceFile } from '../lib/workspaceFileActions.js';
import { getBrowserLocalStorage } from '../lib/workspaceStorageAccess.js';
import './PhiVaultLite.css';
import './PhiVaultMigration.css';

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function detailValue(value, fallback = '—') {
  if (Array.isArray(value)) return value.length ? value.join(', ') : fallback;
  return value || fallback;
}

function updateArtifactInList(artifacts, artifactId, updater) {
  return artifacts.map((artifact) => (artifact.artifactId === artifactId ? updater(artifact) : artifact));
}

function getInitialVaultScanSource() {
  if (typeof window === 'undefined') return VAULT_SCAN_SOURCE_SYNC;
  return getRequestedVaultScanSource(getBrowserLocalStorage());
}

export default function PhiVaultLite({ onOpenFile, onFilesChanged }) {
  const fileInputRef = useRef(null);
  const latestImport = useRef(0);
  const transactionalScan = useRef(0);
  const [transactionalFiles, setTransactionalFiles] = useState([]);
  const [transactionalRecovery, setTransactionalRecovery] = useState([]);
  const [transactionalUnavailable, setTransactionalUnavailable] = useState(false);
  const [fileActionPending, setFileActionPending] = useState(false);
  const [fileName, setFileName] = useState('');
  const [trashedFiles, setTrashedFiles] = useState(() => scanRecentWorkspaces({ trashed: true }));
  const [syncArtifacts, setSyncArtifacts] = useState(() => scanContinuityArtifacts());
  const [status, setStatus] = useState('Local manifest ready');
  const [copyStatus, setCopyStatus] = useState('');
  const [storageStatus, setStorageStatus] = useState(null);
  const [workspaceAsyncStatus, setWorkspaceAsyncStatus] = useState(null);
  const [asyncRegistryStatus, setAsyncRegistryStatus] = useState(null);
  const [asyncArtifacts, setAsyncArtifacts] = useState([]);
  const [requestedVaultScanSource, setRequestedVaultScanSource] = useState(getInitialVaultScanSource);
  const [storagePreferenceStatus, setStoragePreferenceStatus] = useState(null);
  const [migrationPlan, setMigrationPlan] = useState(null);
  const [migrationResult, setMigrationResult] = useState(null);
  const [verificationReport, setVerificationReport] = useState(null);
  const [importedManifest, setImportedManifest] = useState(null);
  const [importedBackup, setImportedBackup] = useState(null);
  const [importErrors, setImportErrors] = useState([]);
  const [query, setQuery] = useState('');
  const [appFilter, setAppFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [selectedArtifact, setSelectedArtifact] = useState(null);
  const [tagInput, setTagInput] = useState('');
  const [projectInput, setProjectInput] = useState('');

  const migrationSummary = useMemo(() => (migrationPlan ? summarizeMigrationPlan(migrationPlan) : null), [migrationPlan]);
  const migrationReport = useMemo(() => (migrationPlan ? createStorageMigrationReport({ plan: migrationPlan, result: migrationResult }) : null), [migrationPlan, migrationResult]);
  const migrationConflictKeys = useMemo(() => getMigrationConflictKeys(migrationPlan, 5), [migrationPlan]);
  const verificationProblemKeys = useMemo(() => getVerificationProblemKeys(verificationReport, 5), [verificationReport]);
  const readinessReport = useMemo(() => (storageStatus ? createStorageReadinessReport({ storageStatus, verificationReport }) : null), [storageStatus, verificationReport]);
  const registryParityReport = useMemo(() => (
    asyncRegistryStatus
      ? createArtifactRegistryParityReport({
        syncArtifacts,
        asyncArtifacts,
        asyncAdapterId: workspaceAsyncStatus?.adapterId ?? 'unknown',
      })
      : null
  ), [syncArtifacts, asyncArtifacts, asyncRegistryStatus, workspaceAsyncStatus]);
  const registryParitySummary = useMemo(() => (registryParityReport ? summarizeArtifactRegistryParity(registryParityReport) : null), [registryParityReport]);
  const registryParityProblemIds = useMemo(() => getArtifactRegistryParityProblemIds(registryParityReport, 5), [registryParityReport]);
  const vaultScanSwitchReport = useMemo(() => (
    registryParityReport
      ? createVaultScanSwitchReport({
        workspaceAsyncStatus,
        registryParityReport,
        storagePreferenceStatus,
      })
      : null
  ), [workspaceAsyncStatus, registryParityReport, storagePreferenceStatus]);
  const vaultScanSwitchSummary = useMemo(() => (vaultScanSwitchReport ? summarizeVaultScanSwitchReport(vaultScanSwitchReport) : null), [vaultScanSwitchReport]);
  const vaultVisibleScanPolicy = useMemo(() => createVaultVisibleScanPolicy({
    requestedSource: requestedVaultScanSource,
    vaultScanSwitchReport,
  }), [requestedVaultScanSource, vaultScanSwitchReport]);
  const vaultVisibleScanSummary = useMemo(() => summarizeVaultVisibleScanPolicy(vaultVisibleScanPolicy), [vaultVisibleScanPolicy]);
  const artifacts = useMemo(() => [
    ...selectVisibleVaultArtifacts({ syncArtifacts, asyncArtifacts, policy: vaultVisibleScanPolicy }),
    ...transactionalFiles.filter(({ state }) => state === 'saved')
      .map(({ key, record, revision }) => storedDraftToArtifact(key, record, revision)),
  ], [syncArtifacts, asyncArtifacts, vaultVisibleScanPolicy, transactionalFiles]);
  const visibleScanSourceLabel = vaultVisibleScanSummary.activeSource === VAULT_SCAN_SOURCE_ASYNC ? 'Async adapter scan' : 'Sync localStorage scan';

  const filteredArtifacts = useMemo(() => filterArtifacts(artifacts, query, appFilter, kindFilter, projectFilter), [appFilter, artifacts, kindFilter, projectFilter, query]);

  const manifest = useMemo(() => createProjectManifest({
    projectId: 'local_phioffice369_project',
    title: 'Local PhiOffice369 Workspace',
    description: 'Browser-local project manifest generated by PhiVault-lite.',
    owner: 'local-browser-user',
    tags: ['local-first', 'prototype', 'phioffice369'],
    artifacts,
  }), [artifacts]);

  const groupedArtifacts = useMemo(() => groupArtifactsByApp(filteredArtifacts), [filteredArtifacts]);
  const exportTimeline = useMemo(() => buildExportTimeline(artifacts), [artifacts]);
  const exportReceiptCount = exportTimeline.length;
  const appOptions = useMemo(() => uniqueArtifactValues(artifacts, 'app'), [artifacts]);
  const kindOptions = useMemo(() => uniqueArtifactValues(artifacts, 'kind'), [artifacts]);
  const projectOptions = useMemo(() => uniqueArtifactValues(artifacts, 'projectFolder'), [artifacts]);
  const selectedFile = useMemo(() => selectedArtifact &&
    scanRecentWorkspaces({ transactionalFiles }).find(({ key }) => key === selectedArtifact.path), [selectedArtifact, transactionalFiles]);
  const selectedReceipt = selectedArtifact?.receipts?.[0] ?? null;
  const projectFolderCount = projectOptions.filter((option) => option !== 'all').length;

  function createMigrationAdapters() {
    return {
      sourceAdapter: createBrowserStorageAdapter(window, { preferredBackend: 'localStorage' }),
      targetAdapter: createBrowserStorageAdapter(window, { preferredBackend: 'indexedDB' }),
    };
  }

  async function refreshStorageStatus() {
    const nextStatus = await getStorageStatus(window).catch(() => null);
    setStorageStatus(nextStatus);
    if (!nextStatus) return;
    setRequestedVaultScanSource(getRequestedVaultScanSource(getBrowserLocalStorage()));

    try {
      const [nextAsyncStatus, nextAsyncRegistryStatus, nextAsyncArtifacts] = await Promise.all([
        createWorkspaceAsyncStatus({ environment: window }),
        createAsyncArtifactRegistryStatus({ environment: window }),
        scanContinuityArtifactsAsync({ environment: window }),
      ]);
      setWorkspaceAsyncStatus(nextAsyncStatus);
      setAsyncRegistryStatus(nextAsyncRegistryStatus);
      setAsyncArtifacts(nextAsyncArtifacts);
      setStoragePreferenceStatus(createStoragePreferenceStatus({
        storage: getBrowserLocalStorage(),
        activeAdapterId: nextAsyncStatus.adapterId,
      }));
    } catch (error) {
      setWorkspaceAsyncStatus({
        schema: 'phioffice369.workspace_storage_async.v0.1',
        createdAt: new Date().toISOString(),
        adapterId: 'unavailable',
        available: false,
        snapshotCount: 0,
        error: error?.message ?? 'unknown error',
      });
      setAsyncRegistryStatus(null);
      setAsyncArtifacts([]);
      setStoragePreferenceStatus(createStoragePreferenceStatus({
        storage: getBrowserLocalStorage(),
        activeAdapterId: nextStatus.activeAdapterId,
      }));
    }
  }

  async function refreshTransactionalFiles() {
    const scan = ++transactionalScan.current;
    try {
      const { files, recovery } = await readTransactionalWorkspace();
      if (scan !== transactionalScan.current) return;
      setTransactionalFiles(files);
      setTransactionalRecovery(recovery);
      setTransactionalUnavailable(false);
      setTrashedFiles(scanRecentWorkspaces({ trashed: true, transactionalFiles: files }));
    } catch {
      if (scan !== transactionalScan.current) return;
      setTransactionalFiles([]);
      setTransactionalRecovery([]);
      setTransactionalUnavailable(true);
      setTrashedFiles(scanRecentWorkspaces({ trashed: true }));
    }
  }

  useEffect(() => {
    void refreshStorageStatus();
    void refreshTransactionalFiles();
    return () => { transactionalScan.current += 1; };
  }, []);

  function refreshFiles() {
    void refreshTransactionalFiles();
    onFilesChanged?.();
  }

  function refreshArtifacts() {
    refreshFiles();
    const nextArtifacts = scanContinuityArtifacts();
    setSyncArtifacts(nextArtifacts);
    setSelectedArtifact(null);
    setTagInput('');
    setProjectInput('');
    refreshStorageStatus();
    setStatus(`Scanned ${nextArtifacts.length} sync continuity item${nextArtifacts.length === 1 ? '' : 's'}; visible source: ${visibleScanSourceLabel}`);
  }

  function resetFilters() {
    setQuery('');
    setAppFilter('all');
    setKindFilter('all');
    setProjectFilter('all');
    setStatus('Vault filters reset');
  }

  function selectArtifact(artifact) {
    setSelectedArtifact(artifact);
    setFileName(artifact.title);
    setTagInput((artifact.tags ?? []).join(', '));
    setProjectInput(artifact.projectFolder ?? '');
  }

  function exportManifest() {
    downloadJson('phioffice369-local-project-manifest.json', manifest);
    setStatus('Project manifest exported');
  }

  async function exportWorkspaceBackup() {
    try {
      const payload = await createCompleteWorkspaceBackup({ manifest });
      const safeTimestamp = payload.createdAt.replace(/[:.]/g, '-');
      downloadJson(`phioffice369-workspace-backup-${safeTimestamp}.json`, payload);
      const recovery = payload.transactionalRecovery?.length ?? 0;
      setStatus(`Workspace backup exported with ${payload.storageSnapshot.length} local items. The backup is unencrypted.${recovery ? ` ${recovery} records included for manual recovery.` : ''}`);
    } catch {
      setStatus('Could not read browser storage for a workspace backup.');
    }
  }

  function exportMigrationReport() {
    if (!migrationReport) {
      setStatus('Create a migration plan before exporting a report');
      return;
    }

    const safeTimestamp = migrationReport.createdAt.replace(/[:.]/g, '-');
    downloadJson(`phioffice369-storage-migration-report-${safeTimestamp}.json`, migrationReport);
    setStatus('Redacted storage migration report exported');
  }

  function exportVerificationReport() {
    if (!verificationReport) {
      setStatus('Run migration verification before exporting a verification report');
      return;
    }

    const safeTimestamp = verificationReport.createdAt.replace(/[:.]/g, '-');
    downloadJson(`phioffice369-storage-verification-report-${safeTimestamp}.json`, verificationReport);
    setStatus('Redacted storage verification report exported');
  }

  function exportReadinessReport() {
    if (!readinessReport) {
      setStatus('Storage readiness report is not available yet');
      return;
    }

    const safeTimestamp = readinessReport.createdAt.replace(/[:.]/g, '-');
    downloadJson(`phioffice369-storage-readiness-report-${safeTimestamp}.json`, readinessReport);
    setStatus('Storage readiness report exported');
  }

  async function planIndexedDbMigration() {
    if (!window.indexedDB) {
      setStatus('IndexedDB is not available in this browser');
      return;
    }

    try {
      const { sourceAdapter, targetAdapter } = createMigrationAdapters();
      const plan = await createStorageMigrationPlan({ sourceAdapter, targetAdapter });
      setMigrationPlan(plan);
      setMigrationResult(null);
      setVerificationReport(null);
      setStatus(`Migration plan ready: ${plan.missingInTargetCount} missing, ${plan.alreadySyncedCount} synced, ${plan.conflictCount} conflicts`);
    } catch (error) {
      setStatus(`Could not create migration plan: ${error?.message ?? 'unknown error'}`);
    }
  }

  async function copyMissingToIndexedDb() {
    if (!window.indexedDB) {
      setStatus('IndexedDB is not available in this browser');
      return;
    }

    try {
      const { sourceAdapter, targetAdapter } = createMigrationAdapters();
      const { plan, result } = await migrateStorage({ sourceAdapter, targetAdapter, dryRun: false, overwrite: false });
      setMigrationPlan(plan);
      setMigrationResult(result);
      setVerificationReport(null);
      await refreshStorageStatus();
      setStatus(`IndexedDB safe copy complete: ${result.appliedCount} copied, ${result.skippedCount} skipped, ${result.conflictCount} conflicts`);
    } catch (error) {
      setStatus(`Could not copy to IndexedDB: ${error?.message ?? 'unknown error'}`);
    }
  }

  async function verifyIndexedDbCopy() {
    if (!window.indexedDB) {
      setStatus('IndexedDB is not available in this browser');
      return;
    }

    try {
      const { sourceAdapter, targetAdapter } = createMigrationAdapters();
      const report = await verifyStorageMigration({ sourceAdapter, targetAdapter });
      setVerificationReport(report);
      setStatus(report.verified ? 'IndexedDB verification passed: target matches localStorage source' : `IndexedDB verification needs review: ${report.missingInTargetCount} missing, ${report.mismatchedCount} mismatched`);
    } catch (error) {
      setStatus(`Could not verify IndexedDB copy: ${error?.message ?? 'unknown error'}`);
    }
  }

  async function enableIndexedDbPilot() {
    if (!readinessReport) {
      setStatus('Run storage verification before enabling IndexedDB pilot mode');
      return;
    }

    const preference = createIndexedDbPilotPreference(readinessReport);
    writeStorageBackendPreference(getBrowserLocalStorage(), preference);
    await refreshStorageStatus();
    setStatus(readinessReport.canEnableIndexedDbPilot ? 'IndexedDB pilot preference saved. Refresh the app to use pilot storage.' : `IndexedDB pilot blocked: ${readinessReport.blockers.join(', ')}`);
  }

  async function keepLocalStorageMode() {
    const preference = createStorageBackendPreference({ backend: 'localStorage', reason: 'manual_localstorage_preference', readinessReport });
    writeStorageBackendPreference(getBrowserLocalStorage(), preference);
    await refreshStorageStatus();
    setStatus('LocalStorage preference saved. PhiOffice will stay on localStorage mode.');
  }

  async function resetStoragePreference() {
    clearStorageBackendPreference(getBrowserLocalStorage());
    await refreshStorageStatus();
    setStatus('Storage preference reset. PhiOffice will use default localStorage mode after refresh.');
  }

  function saveVaultScanSource(requestedSource) {
    const preference = createVaultScanSourcePreference({
      requestedSource,
      reason: requestedSource === VAULT_SCAN_SOURCE_ASYNC ? 'operator_async_scan_opt_in' : 'operator_sync_scan_preference',
    });
    storeVaultScanSourcePreference(getBrowserLocalStorage(), preference);
    setRequestedVaultScanSource(preference.requestedSource);
    setSelectedArtifact(null);
    refreshStorageStatus();
    setStatus(preference.requestedSource === VAULT_SCAN_SOURCE_ASYNC ? 'Async vault scan requested. It becomes visible only while the scan gate passes.' : 'Sync vault scan preference saved.');
  }

  function resetVaultScanSource() {
    resetVaultScanSourcePreference(getBrowserLocalStorage());
    setRequestedVaultScanSource(VAULT_SCAN_SOURCE_SYNC);
    setSelectedArtifact(null);
    refreshStorageStatus();
    setStatus('Visible vault scan preference reset to sync default.');
  }

  function clearImportPreview() {
    latestImport.current += 1;
    setImportedBackup(null);
    setImportedManifest(null);
    setImportErrors([]);
  }

  async function restoreImportedBackup() {
    if (!importedBackup || fileActionPending) return;
    setFileActionPending(true);
    try {
      const result = await restoreCompleteWorkspaceBackup(importedBackup);
      refreshArtifacts();
      const summary = `Restored ${result.restored} items. Kept ${result.conflicts} conflicting items, skipped ${result.unchanged} identical items and ignored ${result.ignored} settings or unsupported keys.`;
      setStatus(result.ok ? summary : `${result.reason} ${summary}`);
      if (result.ok) clearImportPreview();
    } catch {
      setStatus('Restore could not verify existing IndexedDB files. Retry with browser storage available.');
    } finally {
      setFileActionPending(false);
    }
  }

  async function restoreBackupCopiesToIndexedDb() {
    if (!importedBackup || fileActionPending) return;
    setFileActionPending(true);
    try {
      const result = await restoreBackupFileCopiesToIndexedDb(importedBackup);
      await refreshFiles();
      const summary = 'IndexedDB file copies: ' + result.restored + ' created, '
        + result.unchanged + ' already present, ' + result.conflicts
        + ' collisions preserved. ' + result.ignored
        + ' metadata, receipts or settings not imported by this option.';
      setStatus(result.ok ? summary : (result.reason + ' ' + summary));
      // Keep the backup preview so a partial restore is always retriable.
    } catch (error) {
      setStatus('IndexedDB file recovery could not complete. No existing files were overwritten. '
        + (error?.message ?? 'You can retry the same backup.'));
    } finally {
      setFileActionPending(false);
    }
  }

  async function manageFile(file, action) {
    if (fileActionPending) return;
    setFileActionPending(true);
    try {
      let result;
      if (action === 'migrate') result = await migrateWorkspaceFile(file.key);
      else if (file.revision !== undefined) result = await changeTransactionalFile(file, action, fileName);
      else result = changeWorkspaceFile(file.key, action, fileName);
      if (!result.ok) {
        setStatus(result.message);
        return;
      }
      refreshArtifacts();
      const messages = {
        rename: 'File renamed.',
        duplicate: 'File duplicated.',
        trash: 'File moved to Trash. You can restore it here.',
        restore: 'File restored from Trash.',
        migrate: 'Verified IndexedDB copy created. The original draft is available in standard storage.',
        'standard-copy': 'Standard copy created. Open it to resume standard saves. The IndexedDB copy is available in PhiVault.',
      };
      setStatus(messages[action] + (result.metadataFailed ? ' Tags and folder could not be copied.' : ''));
    } catch (error) {
      setStatus(`File action could not complete. ${error?.message ?? 'Check browser storage and retry.'}`);
    } finally {
      setFileActionPending(false);
    }
  }

  async function copyJson(payload, label) {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopyStatus(`${label} copied`);
    } catch {
      setCopyStatus('Copy unavailable in this browser');
    }
  }

  function copyManifest() {
    copyJson(manifest, 'Manifest JSON');
  }

  function copyMigrationReport() {
    if (!migrationReport) {
      setStatus('Create a migration plan before copying a report');
      return;
    }
    copyJson(migrationReport, 'Redacted migration report');
  }

  function copyVerificationReport() {
    if (!verificationReport) {
      setStatus('Run migration verification before copying a verification report');
      return;
    }
    copyJson(verificationReport, 'Redacted verification report');
  }

  function copyReadinessReport() {
    if (!readinessReport) {
      setStatus('Storage readiness report is not available yet');
      return;
    }
    copyJson(readinessReport, 'Storage readiness report');
  }

  function copyPreferenceStatus() {
    if (!storagePreferenceStatus) {
      setStatus('Storage preference status is not available yet');
      return;
    }
    copyJson(storagePreferenceStatus, 'Storage preference status');
  }

  function copyAsyncStatus() {
    if (!workspaceAsyncStatus) {
      setStatus('Workspace async storage status is not available yet');
      return;
    }
    copyJson(workspaceAsyncStatus, 'Workspace async storage status');
  }

  function copyAsyncRegistryStatus() {
    if (!asyncRegistryStatus) {
      setStatus('Async artifact registry status is not available yet');
      return;
    }
    copyJson(asyncRegistryStatus, 'Async artifact registry status');
  }

  function copyRegistryParityReport() {
    if (!registryParityReport) {
      setStatus('Registry parity report is not available yet');
      return;
    }
    copyJson(registryParityReport, 'Artifact registry parity report');
  }

  function copyVaultScanSwitchReport() {
    if (!vaultScanSwitchReport) {
      setStatus('Vault scan switch gate report is not available yet');
      return;
    }
    copyJson(vaultScanSwitchReport, 'Vault scan switch gate report');
  }

  function copyVaultVisibleScanPolicy() {
    if (!vaultVisibleScanPolicy) {
      setStatus('Visible vault scan policy is not available yet');
      return;
    }
    copyJson(vaultVisibleScanPolicy, 'Visible vault scan policy');
  }

  function copySelectedArtifact() {
    if (!selectedArtifact) return;
    copyJson(selectedArtifact, 'Artifact JSON');
  }

  function copySelectedReceipt() {
    if (!selectedReceipt) return;
    copyJson(selectedReceipt, 'Receipt JSON');
  }

  function updateSelectedMetadata(metadata, statusMessage) {
    if (!selectedArtifact) return;
    let nextMetadata;
    try {
      nextMetadata = writeArtifactMetadata(selectedArtifact.artifactId, metadata);
    } catch {
      setStatus('Could not save tags or folder. Browser storage is full or unavailable.');
      return;
    }
    const updateWithMetadata = (artifact) => ({
      ...artifact,
      tags: nextMetadata.tags,
      projectFolder: nextMetadata.projectFolder,
      metadata: {
        ...(artifact.metadata ?? {}),
        tags: nextMetadata.tags,
        projectFolder: nextMetadata.projectFolder,
        metadataUpdatedAt: nextMetadata.updatedAt,
      },
    });

    setSyncArtifacts((currentArtifacts) => updateArtifactInList(currentArtifacts, selectedArtifact.artifactId, updateWithMetadata));
    setAsyncArtifacts((currentArtifacts) => updateArtifactInList(currentArtifacts, selectedArtifact.artifactId, updateWithMetadata));
    setSelectedArtifact((currentSelected) => (currentSelected ? updateWithMetadata(currentSelected) : currentSelected));
    setTagInput(nextMetadata.tags.join(', '));
    setProjectInput(nextMetadata.projectFolder ?? '');
    refreshStorageStatus();
    if (selectedFile?.revision !== undefined) void refreshTransactionalFiles();
    setStatus(statusMessage(nextMetadata));
  }

  function saveSelectedTags() {
    const tags = parseTagInput(tagInput);
    updateSelectedMetadata({ tags }, (metadata) => `Saved ${metadata.tags.length} local tag${metadata.tags.length === 1 ? '' : 's'}`);
  }

  function saveSelectedProjectFolder() {
    const projectFolder = normalizeProjectFolder(projectInput);
    updateSelectedMetadata({ projectFolder }, (metadata) => (metadata.projectFolder ? `Assigned to ${metadata.projectFolder}` : 'Removed project folder assignment'));
  }

  function clearSelectedTags() {
    setTagInput('');
  }

  function clearProjectInput() {
    setProjectInput('');
  }

  function triggerImport() {
    fileInputRef.current?.click();
  }

  async function importManifest(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    event.target.value = '';
    clearImportPreview();
    const revision = latestImport.current;
    try {
      const { previewState } = await createVaultImportPreviewFromFile(file);
      if (revision === latestImport.current) {
        applyVaultImportPreviewState(previewState, { setImportedBackup, setImportedManifest, setStatus, setImportErrors });
      }
    } catch {
      if (revision === latestImport.current) setStatus('Could not read that manifest or backup JSON.');
    }
  }

  function handleArtifactKeyDown(event, artifact) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectArtifact(artifact);
    }
  }

  return (
    <section className="phivault-lite section-block fade-in">
      <div className="vault-hero panel">
        <FolderLock aria-hidden="true" />
        <div>
          <p className="eyebrow">PhiVault-lite</p>
          <h2>Local project continuity</h2>
          <p>Find, organize, and back up the files saved in this browser.</p>
          <p><a href={import.meta.env.BASE_URL + 'workbenches/filenameclinic/index.html'} target="_blank" rel="noopener noreferrer">FileNameClinic (manual name-plan companion)</a> - type invented basename pairs to inspect modeled collisions and cycles. No file selection, scan, rename, storage or automatic handoff; existing title rename stays separate.</p>
          <p className="vault-status" role="status">{status}</p>
          {importErrors.length > 0 && <ul>{importErrors.slice(0, 4).map((error) => <li key={error}>{error}</li>)}</ul>}
          {copyStatus && <p className="vault-copy-status">{copyStatus}</p>}
        </div>
        <div className="vault-actions">
          <button type="button" onClick={refreshArtifacts}><RefreshCw aria-hidden="true" /> Refresh scan</button>
          <button type="button" onClick={copyManifest}><ClipboardCopy aria-hidden="true" /> Copy manifest</button>
          <button type="button" onClick={triggerImport}><Upload aria-hidden="true" /> Import preview</button>
          <button type="button" onClick={exportManifest}><Download aria-hidden="true" /> Export manifest</button>
          <button type="button" onClick={exportWorkspaceBackup}><Download aria-hidden="true" /> Backup workspace</button>
          <input ref={fileInputRef} className="vault-file-input" type="file" accept="application/json,.json" onChange={importManifest} />
        </div>
      </div>

      <div className="vault-grid">
        <aside className="panel vault-summary">
          <ShieldCheck aria-hidden="true" />
          <h3>Manifest envelope</h3>
          <code>{manifest.schema}</code>
          <div className="vault-stat-grid">
            <div><strong>{artifacts.length}</strong><span>visible items</span></div>
            <div><strong>{filteredArtifacts.length}</strong><span>shown</span></div>
            <div><strong>{exportReceiptCount}</strong><span>exports</span></div>
            <div><strong>{projectFolderCount}</strong><span>folders</span></div>
          </div>
          <p>Visible source: {visibleScanSourceLabel}. Nothing is uploaded; this view only reads browser-local storage and imported JSON files you select.</p>

          {storageStatus && (
            <details className="vault-storage-tools">
              <summary>Storage and migration tools</summary>
            <div className="storage-status-card">
              <Database aria-hidden="true" />
              <div>
                <h3>Storage status</h3>
                <p>{getStorageStatusMessage(storageStatus)}</p>
                <div className="storage-status-grid">
                  <span>Detected: {storageStatus.detectedBackend}</span>
                  <span>Adapter: {storageStatus.activeAdapterId}</span>
                  <span>Snapshot items: {storageStatus.snapshotCount}</span>
                  <span>IndexedDB ready: {storageStatus.readyForIndexedDbMigration ? 'yes' : 'no'}</span>
                </div>
                {workspaceAsyncStatus && (
                  <div className="storage-async-card">
                    <h4>Async workspace runtime</h4>
                    <p>This reports the preference-aware async storage path that future app autosave will use.</p>
                    <div className="storage-readiness-grid">
                      <span>Adapter: {workspaceAsyncStatus.adapterId}</span>
                      <span>Available: {workspaceAsyncStatus.available ? 'yes' : 'no'}</span>
                      <span>Snapshot: {workspaceAsyncStatus.snapshotCount}</span>
                    </div>
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={copyAsyncStatus}>Copy async status</button>
                    </div>
                  </div>
                )}
                {asyncRegistryStatus && (
                  <div className="storage-async-card registry-preview">
                    <h4>Async artifact registry preview</h4>
                    <p>This previews continuity parsing from the preference-aware async adapter without replacing the current visible vault scan.</p>
                    <div className="storage-readiness-grid">
                      <span>Artifacts: {asyncRegistryStatus.artifactCount}</span>
                      <span>Apps: {asyncRegistryStatus.apps.length ? asyncRegistryStatus.apps.join(', ') : 'none'}</span>
                      <span>Kinds: {asyncRegistryStatus.kinds.length ? asyncRegistryStatus.kinds.join(', ') : 'none'}</span>
                    </div>
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={copyAsyncRegistryStatus}>Copy registry status</button>
                    </div>
                  </div>
                )}
                {registryParitySummary && (
                  <div className={`storage-preference-card ${registryParitySummary.parity ? 'matched' : 'mismatch'}`}>
                    <h4>{registryParitySummary.parity ? 'Registry parity passed' : 'Registry parity needs review'}</h4>
                    <p>This compares the current visible sync vault scan against the async preference-aware registry scan.</p>
                    <div className="storage-readiness-grid">
                      <span>Sync: {registryParitySummary.syncCount}</span>
                      <span>Async: {registryParitySummary.asyncCount}</span>
                      <span>Missing async: {registryParitySummary.missingInAsyncCount}</span>
                      <span>Extra async: {registryParitySummary.extraInAsyncCount}</span>
                    </div>
                    {registryParityProblemIds.length > 0 && (
                      <div className="storage-blocker-list">
                        {registryParityProblemIds.map((id) => <code key={id}>{id}</code>)}
                      </div>
                    )}
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={copyRegistryParityReport}>Copy parity report</button>
                    </div>
                  </div>
                )}
                {vaultScanSwitchSummary && (
                  <div className={`storage-preference-card ${vaultScanSwitchSummary.canUseAsyncVaultScan ? 'matched' : 'mismatch'}`}>
                    <h4>{vaultScanSwitchSummary.canUseAsyncVaultScan ? 'Async vault scan allowed' : 'Sync vault scan still recommended'}</h4>
                    <p>The visible vault stays on the safest scan source until async runtime, registry parity, and preference matching all pass.</p>
                    <div className="storage-readiness-grid">
                      <span>Recommended: {vaultScanSwitchSummary.recommendedSource}</span>
                      <span>Async adapter: {vaultScanSwitchSummary.asyncAdapterId}</span>
                      <span>Blockers: {vaultScanSwitchSummary.blockerCount}</span>
                      <span>Sync/Async: {vaultScanSwitchSummary.syncCount}/{vaultScanSwitchSummary.asyncCount}</span>
                    </div>
                    {vaultScanSwitchReport.blockers.length > 0 && (
                      <div className="storage-blocker-list">
                        {vaultScanSwitchReport.blockers.map((blocker) => <code key={blocker}>{blocker}</code>)}
                      </div>
                    )}
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={copyVaultScanSwitchReport}>Copy scan gate</button>
                    </div>
                  </div>
                )}
                {vaultVisibleScanSummary && (
                  <div className={`storage-preference-card ${vaultVisibleScanSummary.activeSource === VAULT_SCAN_SOURCE_ASYNC ? 'matched' : 'mismatch'}`}>
                    <h4>Visible vault scan policy</h4>
                    <p>Sync scan is the default. Async scan becomes visible only after the operator asks for it and the scan gate allows it.</p>
                    <div className="storage-readiness-grid">
                      <span>Requested: {vaultVisibleScanSummary.requestedSource}</span>
                      <span>Active: {vaultVisibleScanSummary.activeSource}</span>
                      <span>Async allowed: {vaultVisibleScanSummary.asyncAllowed ? 'yes' : 'no'}</span>
                      <span>Fallback: {vaultVisibleScanSummary.usedFallback ? 'yes' : 'no'}</span>
                    </div>
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={() => saveVaultScanSource(VAULT_SCAN_SOURCE_SYNC)}>Use sync scan</button>
                      <button type="button" onClick={() => saveVaultScanSource(VAULT_SCAN_SOURCE_ASYNC)} disabled={!vaultScanSwitchSummary?.canUseAsyncVaultScan}>Use async scan</button>
                      <button type="button" onClick={resetVaultScanSource}>Reset scan preference</button>
                      <button type="button" onClick={copyVaultVisibleScanPolicy}>Copy visible policy</button>
                    </div>
                  </div>
                )}
                {storagePreferenceStatus && (
                  <div className={`storage-preference-card ${storagePreferenceStatus.activeMatchesPreference ? 'matched' : 'mismatch'}`}>
                    <h4>{storagePreferenceStatus.label}</h4>
                    <p>{storagePreferenceStatus.message}</p>
                    <div className="storage-readiness-grid">
                      <span>Requested: {storagePreferenceStatus.requestedBackend}</span>
                      <span>Active: {storagePreferenceStatus.activeAdapterId}</span>
                      <span>Matches: {storagePreferenceStatus.activeMatchesPreference ? 'yes' : 'no'}</span>
                      <span>Reason: {storagePreferenceStatus.preference?.reason ?? 'default'}</span>
                    </div>
                    <div className="storage-migration-actions preference-actions">
                      <button type="button" onClick={resetStoragePreference}>Reset storage preference</button>
                      <button type="button" onClick={copyPreferenceStatus}>Copy preference status</button>
                    </div>
                  </div>
                )}
                <div className="storage-migration-actions">
                  <button type="button" onClick={planIndexedDbMigration}>Plan IndexedDB migration</button>
                  <button type="button" onClick={copyMissingToIndexedDb}>Copy missing safely</button>
                  <button type="button" onClick={verifyIndexedDbCopy}>Verify copy</button>
                  <button type="button" onClick={copyMigrationReport}>Copy migration report</button>
                  <button type="button" onClick={exportMigrationReport}>Export migration report</button>
                  <button type="button" onClick={copyVerificationReport}>Copy verify report</button>
                  <button type="button" onClick={exportVerificationReport}>Export verify report</button>
                </div>
                {migrationSummary && (
                  <div className="storage-migration-summary">
                    <span>Source: {migrationSummary.sourceCount}</span>
                    <span>Missing: {migrationSummary.missingInTargetCount}</span>
                    <span>Synced: {migrationSummary.alreadySyncedCount}</span>
                    <span>Conflicts: {migrationSummary.conflictCount}</span>
                    <span>{migrationSummary.safeToCopyWithoutOverwrite ? 'Safe copy path clear' : 'Conflicts require review'}</span>
                  </div>
                )}
                {migrationConflictKeys.length > 0 && (
                  <div className="storage-conflict-preview">
                    <h4>Conflict keys</h4>
                    {migrationConflictKeys.map((key) => <code key={key}>{key}</code>)}
                  </div>
                )}
                {migrationResult && (
                  <p className="storage-migration-result">Last copy: {migrationResult.appliedCount} copied · {migrationResult.skippedCount} skipped · {migrationResult.conflictCount} conflicts</p>
                )}
                {verificationReport && (
                  <div className="storage-verify-summary">
                    <h4>{verificationReport.verified ? 'Verification passed' : 'Verification needs review'}</h4>
                    <span>Source: {verificationReport.sourceCount}</span>
                    <span>Target: {verificationReport.targetCount}</span>
                    <span>Missing: {verificationReport.missingInTargetCount}</span>
                    <span>Mismatched: {verificationReport.mismatchedCount}</span>
                    <span>Extra target: {verificationReport.extraInTargetCount}</span>
                  </div>
                )}
                {verificationProblemKeys.length > 0 && (
                  <div className="storage-conflict-preview">
                    <h4>Verification problem keys</h4>
                    {verificationProblemKeys.map((key) => <code key={key}>{key}</code>)}
                  </div>
                )}
                {readinessReport && (
                  <div className={`storage-readiness-card ${readinessReport.canEnableIndexedDbPilot ? 'ready' : 'blocked'}`}>
                    <h4>{readinessReport.canEnableIndexedDbPilot ? 'IndexedDB pilot ready' : 'IndexedDB pilot blocked'}</h4>
                    <p>{readinessReport.canEnableIndexedDbPilot ? 'Verification passed. You can save a pilot preference, then refresh to test IndexedDB-backed storage.' : 'PhiOffice will stay on localStorage until blockers are cleared.'}</p>
                    <div className="storage-readiness-grid">
                      <span>Verified: {readinessReport.verificationVerified ? 'yes' : 'no'}</span>
                      <span>Missing: {readinessReport.verificationMissingCount}</span>
                      <span>Mismatched: {readinessReport.verificationMismatchedCount}</span>
                      <span>Can pilot: {readinessReport.canEnableIndexedDbPilot ? 'yes' : 'no'}</span>
                    </div>
                    {readinessReport.blockers.length > 0 && (
                      <div className="storage-blocker-list">
                        {readinessReport.blockers.map((blocker) => <code key={blocker}>{blocker}</code>)}
                      </div>
                    )}
                    <div className="storage-migration-actions readiness-actions">
                      <button type="button" onClick={enableIndexedDbPilot} disabled={!readinessReport.canEnableIndexedDbPilot}>Enable IndexedDB pilot</button>
                      <button type="button" onClick={keepLocalStorageMode}>Keep localStorage mode</button>
                      <button type="button" onClick={copyReadinessReport}>Copy readiness</button>
                      <button type="button" onClick={exportReadinessReport}>Export readiness</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            </details>
          )}

          {transactionalUnavailable && <p role="status">Transactional files are unavailable. Check browser storage and refresh the scan.</p>}
          {transactionalRecovery.length > 0 && (
            <div className="import-preview">
              <p>{transactionalRecovery.length} IndexedDB records need manual recovery because their data is damaged or their file key is already in standard storage.</p>
              <button type="button" onClick={() => downloadJson('phioffice369-transactional-recovery.json', transactionalRecovery)}>Download transactional recovery</button>
            </div>
          )}
          {importedBackup && (
            <div className="import-preview backup-preview">
              <h3>Workspace backup preview</h3>
              <p>{typeof importedBackup.source === 'string' ? importedBackup.source : 'Local backup file'}</p>
              <code>{importedBackup.schema}</code>
              <span>{importedBackup.storageSnapshot.length} local items</span>
              <p>Restore adds missing files and metadata to standard storage. Existing keys are kept across both stores.</p>
              <p>For large backups, create separate, independently revisioned IndexedDB file copies instead. Original keys and existing files are preserved. This option does not import tags, receipts or settings.</p>
              {Array.isArray(importedBackup.transactionalRecovery) && importedBackup.transactionalRecovery.length > 0 && <p>This backup also contains records for manual recovery.</p>}
              <button type="button" disabled={fileActionPending} onClick={restoreImportedBackup}>Restore missing items</button>
              <button type="button" disabled={fileActionPending || !isIndexedDbAvailable()} onClick={restoreBackupCopiesToIndexedDb}>Recover file copies to IndexedDB</button>
              <button type="button" disabled={fileActionPending} onClick={() => { clearImportPreview(); setStatus('Backup restore cancelled.'); }}>Cancel restore</button>
            </div>
          )}

          {importedManifest && (
            <div className="import-preview">
              <h3>Imported preview</h3>
              <p>{importedManifest.title}</p>
              <code>{importedManifest.schema}</code>
              <span>{importedManifest.artifacts?.length ?? 0} artifacts</span>
            </div>
          )}
        </aside>

        <section className="panel vault-artifacts">
          <div className="vault-section-heading">
            <div>
              <p className="eyebrow">Local continuity</p>
              <h2>{visibleScanSourceLabel}: detected drafts, grids, decks, and exports</h2>
            </div>
          </div>

          <div className="vault-filter-panel">
            <label className="vault-search-box">
              <Search aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search workspace files" placeholder="Search title, app, kind, label, tag, folder, path, status..." />
            </label>
            <div className="vault-select-row three-selects">
              <label>
                <span>App</span>
                <select value={appFilter} onChange={(event) => setAppFilter(event.target.value)}>
                  {appOptions.map((option) => <option key={option} value={option}>{option === 'all' ? 'All apps' : option}</option>)}
                </select>
              </label>
              <label>
                <span>Kind</span>
                <select value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
                  {kindOptions.map((option) => <option key={option} value={option}>{option === 'all' ? 'All kinds' : option}</option>)}
                </select>
              </label>
              <label>
                <span>Project</span>
                <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
                  {projectOptions.map((option) => <option key={option} value={option}>{option === 'all' ? 'All folders' : option}</option>)}
                </select>
              </label>
              <button type="button" onClick={resetFilters}>Reset filters</button>
            </div>
          </div>

          {exportTimeline.length > 0 && (
            <section className="receipt-timeline">
              <div className="receipt-timeline-heading">
                <div>
                  <p className="eyebrow">Export receipt timeline</p>
                  <h3>Recent visible exports</h3>
                </div>
                <span>{exportTimeline.length} receipt{exportTimeline.length === 1 ? '' : 's'}</span>
              </div>
              <div className="receipt-timeline-list">
                {exportTimeline.slice(0, 8).map(({ artifact, receipt }) => (
                  <article className="receipt-timeline-item" key={artifact.artifactId}>
                    <time>{formatExportTime(receipt.exportedAt)}</time>
                    <div>
                      <h3>{receipt.filename ?? artifact.title}</h3>
                      <p>{receipt.sourceApp} · {receipt.format} · {receipt.compatibility}</p>
                      <code>{receipt.artifactId}</code>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {trashedFiles.length > 0 && (
            <details className="import-preview">
              <summary>Trash ({trashedFiles.length})</summary>
              <p>Trashed files still use browser storage and are included in workspace backups.</p>
              <ul>{trashedFiles.map((file) => (
                <li key={file.key}>{file.title} · {file.app} <button type="button" disabled={fileActionPending} onClick={() => manageFile(file, 'restore')}>Restore {file.title}</button></li>
              ))}</ul>
            </details>
          )}

          {selectedArtifact && (
            <section className="artifact-detail-drawer">
              <div className="artifact-detail-heading">
                <div>
                  <p className="eyebrow">Artifact detail</p>
                  <h3>{selectedArtifact.title}</h3>
                </div>
                <button type="button" className="detail-close-button" onClick={() => setSelectedArtifact(null)}><X aria-hidden="true" /> Close</button>
              </div>

              <div className="detail-metadata-grid">
                <div><span>App</span><strong>{detailValue(selectedArtifact.app)}</strong></div>
                <div><span>Kind</span><strong>{detailValue(selectedArtifact.kind)}</strong></div>
                <div><span>Status</span><strong>{detailValue(selectedArtifact.status)}</strong></div>
                <div><span>Project folder</span><strong>{detailValue(selectedArtifact.projectFolder)}</strong></div>
                <div><span>Source template</span><strong>{detailValue(selectedArtifact.sourceTemplateId)}</strong></div>
                <div><span>Updated</span><strong>{detailValue(selectedArtifact.metadata?.metadataUpdatedAt ?? selectedArtifact.updatedAt)}</strong></div>
              </div>

              <div className="detail-path-box">
                <span>Storage path</span>
                <code>{selectedArtifact.path}</code>
              </div>

              <div className="detail-label-row">
                {(selectedArtifact.labels?.length ? selectedArtifact.labels : ['no_labels']).map((label) => <span key={label}>{label}</span>)}
              </div>

              {selectedFile && (
                <div className="detail-tag-editor">
                  <label><span>File name</span><input value={fileName} maxLength={240} onChange={(event) => setFileName(event.target.value)} /></label>
                  <p>{selectedFile.revision === undefined
                    ? 'Standard browser storage. Create an IndexedDB copy to try transactional saves for this file.'
                    : `Transactional IndexedDB · revision ${selectedFile.revision}. Copy to standard storage to return to standard saves.`}</p>
                  <div className="detail-tag-actions">
                    <button type="button" disabled={fileActionPending} onClick={() => onOpenFile(selectedFile)}>Open file</button>
                    <button type="button" disabled={fileActionPending} onClick={() => manageFile(selectedFile, 'rename')}>Rename file</button>
                    <button type="button" disabled={fileActionPending} onClick={() => manageFile(selectedFile, 'duplicate')}>Duplicate file</button>
                    {selectedFile.revision === undefined
                      ? <button type="button" disabled={fileActionPending || !isIndexedDbAvailable()} onClick={() => manageFile(selectedFile, 'migrate')}>Create IndexedDB copy</button>
                      : <button type="button" disabled={fileActionPending} onClick={() => manageFile(selectedFile, 'standard-copy')}>Copy to standard storage</button>}
                    {selectedFile.isIndependent && <button type="button" disabled={fileActionPending} onClick={() => {
                      if (window.confirm(`Move "${selectedFile.title}" to Trash?`)) manageFile(selectedFile, 'trash');
                    }}>Move to Trash</button>}
                  </div>
                </div>
              )}

              <div className="detail-tag-editor">
                <label>
                  <span>Local tags</span>
                  <input value={tagInput} onChange={(event) => setTagInput(event.target.value)} placeholder="client-work, launch, private" />
                </label>
                <p>Tags are stored as local metadata and included in exported manifests. They do not modify the original draft, grid, deck, or receipt.</p>
                <div className="detail-tag-actions">
                  <button type="button" onClick={saveSelectedTags}>Save tags</button>
                  <button type="button" onClick={clearSelectedTags}>Clear input</button>
                </div>
              </div>

              <div className="detail-tag-editor project-editor">
                <label>
                  <span>Project folder</span>
                  <input value={projectInput} onChange={(event) => setProjectInput(event.target.value)} placeholder="Client Launch, Home Ops, PHI369 Docs" />
                </label>
                <p>Project folders are local organization metadata. They are searchable, filterable, and included in exported manifests.</p>
                <div className="detail-tag-actions">
                  <button type="button" onClick={saveSelectedProjectFolder}>Save folder</button>
                  <button type="button" onClick={clearProjectInput}>Clear input</button>
                </div>
              </div>

              <div className="detail-label-row tag-row">
                {(selectedArtifact.tags?.length ? selectedArtifact.tags : ['no_tags']).map((tag) => <span key={tag}>{tag}</span>)}
                {selectedArtifact.projectFolder && <span>{selectedArtifact.projectFolder}</span>}
              </div>

              {selectedReceipt && (
                <div className="detail-receipt-card">
                  <h3>Receipt metadata</h3>
                  <div className="detail-metadata-grid compact">
                    <div><span>Filename</span><strong>{detailValue(selectedReceipt.filename)}</strong></div>
                    <div><span>Format</span><strong>{detailValue(selectedReceipt.format)}</strong></div>
                    <div><span>Source app</span><strong>{detailValue(selectedReceipt.sourceApp)}</strong></div>
                    <div><span>Compatibility</span><strong>{detailValue(selectedReceipt.compatibility)}</strong></div>
                    <div><span>Exported</span><strong>{detailValue(selectedReceipt.exportedAt)}</strong></div>
                    <div><span>Artifact id</span><strong>{detailValue(selectedReceipt.artifactId)}</strong></div>
                  </div>
                </div>
              )}

              <div className="detail-copy-actions">
                <button type="button" onClick={copySelectedArtifact}><ClipboardCopy aria-hidden="true" /> Copy artifact JSON</button>
                {selectedReceipt && <button type="button" onClick={copySelectedReceipt}><ClipboardCopy aria-hidden="true" /> Copy receipt JSON</button>}
              </div>
            </section>
          )}

          {artifacts.length === 0 ? (
            <div className="empty-vault">
              <Sparkles aria-hidden="true" />
              <h3>No visible continuity items yet</h3>
              <p>Open a template, make a small edit, export a file, and return here to refresh the vault scan. If async scan is active, switch back to sync scan if expected items are missing.</p>
            </div>
          ) : filteredArtifacts.length === 0 ? (
            <div className="empty-vault">
              <Sparkles aria-hidden="true" />
              <h3>No matching continuity items</h3>
              <p>Try clearing the search or changing the app/kind/project filters.</p>
            </div>
          ) : (
            <div className="artifact-groups">
              {Object.entries(groupedArtifacts).map(([app, appArtifacts]) => (
                <section className="artifact-group" key={app}>
                  <div className="artifact-group-heading">
                    <h3>{app}</h3>
                    <span>{appArtifacts.length} item{appArtifacts.length === 1 ? '' : 's'}</span>
                  </div>
                  <div className="artifact-list">
                    {appArtifacts.map((artifact) => (
                      <article
                        className={`artifact-row ${artifact.kind === 'export_receipt' ? 'export-row' : ''} ${selectedArtifact?.artifactId === artifact.artifactId ? 'selected' : ''}`}
                        key={artifact.artifactId}
                        role="button"
                        tabIndex={0}
                        onClick={() => selectArtifact(artifact)}
                        onKeyDown={(event) => handleArtifactKeyDown(event, artifact)}
                      >
                        <div>
                          <span>{artifact.app} · {artifact.kind}</span>
                          <h3>{artifact.title}</h3>
                          <p>{artifact.path}</p>
                        </div>
                        <div className="artifact-badges">
                          <span>{artifact.status}</span>
                          {artifact.projectFolder && <span>{artifact.projectFolder}</span>}
                          {artifact.receipts?.[0]?.format && <span>{artifact.receipts[0].format}</span>}
                          {artifact.labels.map((label) => <span key={label}>{label}</span>)}
                          {artifact.tags?.map((tag) => <span key={tag}>{tag}</span>)}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
