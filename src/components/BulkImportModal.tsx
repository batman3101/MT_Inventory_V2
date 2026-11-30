import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Modal, Upload, Table, Button, Alert, Progress, Space, Tag, Tooltip, Select, message } from 'antd';
import { FileExcelOutlined, DownloadOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import type { UploadFile } from 'antd/es/upload/interface';
import { useTranslation } from 'react-i18next';
import { useFactoryStore } from '@/store/factory.store';
import { useAuthStore } from '@/store/auth.store';
import { parseExcelFile, validateFileSize, validateFileType } from '@/utils/excelImport';
import { downloadTemplate } from '@/utils/excelTemplates';
import {
  validateInventoryRows,
  validatePartPriceRows,
  validateSupplierRows,
  bulkImportInventory,
  bulkImportPartPrices,
  bulkImportSuppliers
} from '@/services/bulkImport.service';
import type { ImportType, ValidationResult, ParsedRow, TemplateLanguage, InventoryImportRow, PartPriceImportRow, SupplierImportRow, BulkImportResult } from '@/types/bulkImport.types';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  importType: ImportType;
  onSuccess: () => void;
}

type Step = 'upload' | 'preview' | 'importing' | 'complete';

const BulkImportModal: React.FC<BulkImportModalProps> = ({
  open,
  onClose,
  importType,
  onSuccess
}) => {
  const { t, i18n } = useTranslation();
  const { isObserverMode, activeFactory, viewingFactory } = useFactoryStore();
  const { user } = useAuthStore();
  // the factory on screen right now (the one being viewed, else the user's own)
  const factoryId = viewingFactory?.factory_id ?? activeFactory?.factory_id ?? null;

  const [step, setStep] = useState<Step>('upload');
  const [, setFile] = useState<UploadFile | null>(null);
  const [, setParsedData] = useState<ParsedRow[]>([]);
  const [validationResults, setValidationResults] = useState<ValidationResult[]>([]);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [templateLang, setTemplateLang] = useState<TemplateLanguage>(i18n.language === 'vi' ? 'vi' : 'ko');
  // the factory the shown preview was validated for; the import is refused if it is not the current one
  const [validatedFactoryId, setValidatedFactoryId] = useState<string | null>(null);
  // Each picked file starts a "run"; closing, reopening or switching factory starts a new one, so a
  // parse/validation still running for an earlier file can no longer put its result on screen (audit
  // MT-AUDIT2-02: a cancelled file's preview came back after a factory switch and changed the other factory).
  const runRef = useRef(0);
  const importingRef = useRef(false);

  const resetState = useCallback(() => {
    runRef.current += 1;
    setStep('upload');
    setFile(null);
    setParsedData([]);
    setValidationResults([]);
    setValidatedFactoryId(null);
    setImporting(false);
    setImportProgress(0);
    setError(null);
  }, []);

  // A fresh window every time it opens or closes (a successful import closes it from the page without
  // going through handleClose, and reopening used to show the old "complete" step without an upload box
  // — audit MT-AUDIT2-07), and whenever the factory changes.
  useEffect(() => {
    resetState();
  }, [open, factoryId, resetState]);

  const handleClose = useCallback(() => {
    resetState();
    onClose();
  }, [onClose, resetState]);

  // Handle file upload
  const handleFileChange = useCallback(async (info: { file: UploadFile }) => {
    const uploadFile = info.file;
    // With beforeUpload returning false, antd hands onChange the File itself (a copy of the picked file),
    // not an UploadFile wrapper, so originFileObj is missing; it used to end the handler here and the
    // window never reacted to a picked file (audit MT-EXISTING-01).
    const rawFile = (uploadFile.originFileObj ?? (uploadFile as unknown as File)) as File | undefined;
    if (!rawFile) return;

    // Validate file type
    if (!validateFileType(rawFile)) {
      message.error(t('bulkImport.errors.invalidFormat'));
      return;
    }

    // Validate file size
    if (!validateFileSize(rawFile)) {
      message.error(t('bulkImport.errors.fileTooLarge'));
      return;
    }

    if (!factoryId) return;
    const run = ++runRef.current;
    const runFactoryId = factoryId;

    setFile(uploadFile);
    setError(null);

    try {
      // Parse Excel
      const { rows } = await parseExcelFile(rawFile, importType);
      if (run !== runRef.current) return; // closed, reopened or factory switched meanwhile

      if (rows.length === 0) {
        message.error(t('bulkImport.errors.emptyFile'));
        return;
      }

      setParsedData(rows);

      // Validate rows (all lookups for the factory of this run)
      let results: ValidationResult[];
      switch (importType) {
        case 'inventory':
          results = await validateInventoryRows(rows as InventoryImportRow[], runFactoryId);
          break;
        case 'partPrices':
          results = await validatePartPriceRows(rows as PartPriceImportRow[], runFactoryId);
          break;
        case 'suppliers':
          results = await validateSupplierRows(rows as SupplierImportRow[], runFactoryId);
          break;
        default:
          results = [];
      }
      if (run !== runRef.current) return;

      setValidationResults(results);
      setValidatedFactoryId(runFactoryId);
      setStep('preview');
    } catch (err) {
      if (run !== runRef.current) return;
      console.error('Parse error:', err);
      message.error(t('bulkImport.errors.invalidFormat'));
    }
  }, [importType, t, factoryId]);

  // Handle import
  const handleImport = useCallback(async () => {
    if (!user || importingRef.current || isObserverMode) return;

    const validRows = validationResults.filter(r => r.valid).map(r => r.data!);
    if (validRows.length === 0) return;

    // The rows were checked for one factory; never save them into another (store read directly, not the render value)
    const { viewingFactory: viewing, activeFactory: active } = useFactoryStore.getState();
    const currentFactoryId = viewing?.factory_id ?? active?.factory_id ?? null;
    if (!validatedFactoryId || validatedFactoryId !== currentFactoryId) {
      setError(t('bulkImport.errors.factoryChanged'));
      return;
    }

    const run = runRef.current;
    importingRef.current = true;
    setImporting(true);
    setStep('importing');
    setImportProgress(10);

    try {
      let result: BulkImportResult | undefined;
      switch (importType) {
        case 'inventory':
          result = await bulkImportInventory(validRows as InventoryImportRow[], user.user_id, validatedFactoryId);
          break;
        case 'partPrices':
          result = await bulkImportPartPrices(validRows as PartPriceImportRow[], user.user_id, validatedFactoryId);
          break;
        case 'suppliers':
          result = await bulkImportSuppliers(validRows as SupplierImportRow[], user.user_id, validatedFactoryId);
          break;
      }
      const stillOpen = run === runRef.current;

      if (stillOpen) setImportProgress(100);

      if (result?.success) {
        if (stillOpen) setStep('complete');
        message.success(t('bulkImport.success.imported', { count: result.insertedCount }));
        if (result.updatedCount > 0) {
          message.info(t('bulkImport.success.updated', { count: result.updatedCount }));
        }
        onSuccess();
      } else if (result?.errorKey === 'bulkImport.errors.resultUnknown' || result?.errorKey === 'bulkImport.errors.resultUncertain') {
        // Saved, or perhaps saved (no answer from the database): never offer the same preview again. The list
        // is reloaded; picking the file again re-runs validation, which refuses rows that are already there.
        message.warning({ content: t(result.errorKey), duration: 10 });
        if (stillOpen) setStep('complete');
        onSuccess();
      } else if (stillOpen) {
        // the database refused the statement (one statement, all or nothing): nothing was saved, so the
        // same preview can be imported again
        const msg = t(result?.errorKey ?? 'bulkImport.errors.importFailed');
        setError(result?.errorDetail ? `${msg} (${result.errorDetail})` : msg);
        setStep('preview');
      }
    } catch (err) {
      console.error('Import error:', err);
      if (run === runRef.current) {
        setError(t('bulkImport.errors.importFailed'));
        setStep('preview');
      }
    } finally {
      importingRef.current = false;
      if (run === runRef.current) setImporting(false);
    }
  }, [validationResults, validatedFactoryId, importType, user, isObserverMode, t, onSuccess]);

  // Template download
  const handleDownloadTemplate = useCallback(() => {
    downloadTemplate(importType, templateLang);
  }, [importType, templateLang]);

  // Summary stats
  const validCount = validationResults.filter(r => r.valid).length;
  const invalidCount = validationResults.filter(r => !r.valid).length;
  const updateCount = importType === 'inventory'
    ? validationResults.filter(r => r.valid && (r.data as InventoryImportRow)?.isUpdate).length
    : 0;
  const insertCount = validCount - updateCount;

  // Table columns for preview
  const getColumns = () => {
    const statusColumn = {
      title: t('bulkImport.validation.valid'),
      dataIndex: 'valid',
      key: 'valid',
      width: 80,
      render: (_: unknown, record: ValidationResult) => (
        record.valid ? (
          <Tag color="success" icon={<CheckCircleOutlined />}>{t('bulkImport.validation.valid')}</Tag>
        ) : (
          <Tooltip title={record.errors.map(e => t(e.message, e.params)).join(', ')}>
            <Tag color="error" icon={<CloseCircleOutlined />}>{t('bulkImport.validation.invalid')}</Tag>
          </Tooltip>
        )
      )
    };

    const baseColumns = {
      inventory: [
        { title: t('parts.partCode'), dataIndex: ['data', 'part_code'], key: 'part_code' },
        { title: t('inventory.quantity'), dataIndex: ['data', 'quantity'], key: 'quantity' },
        { title: t('inventory.location'), dataIndex: ['data', 'location'], key: 'location' },
      ],
      partPrices: [
        { title: t('parts.partCode'), dataIndex: ['data', 'part_code'], key: 'part_code' },
        { title: t('partPrice.unitPrice'), dataIndex: ['data', 'unit_price'], key: 'unit_price' },
        { title: t('partPrice.currency'), dataIndex: ['data', 'currency'], key: 'currency' },
        { title: t('partPrice.effectiveDate'), dataIndex: ['data', 'effective_from'], key: 'effective_from' },
      ],
      suppliers: [
        { title: t('suppliers.code'), dataIndex: ['data', 'supplier_code'], key: 'supplier_code' },
        { title: t('suppliers.name'), dataIndex: ['data', 'supplier_name'], key: 'supplier_name' },
        { title: t('suppliers.contact'), dataIndex: ['data', 'contact_person'], key: 'contact_person' },
        { title: t('suppliers.phone'), dataIndex: ['data', 'phone'], key: 'phone' },
      ],
    };

    return [statusColumn, ...baseColumns[importType]];
  };

  const getTitle = () => {
    const titles: Record<ImportType, string> = {
      inventory: t('bulkImport.template.inventory'),
      partPrices: t('bulkImport.template.partPrices'),
      suppliers: t('bulkImport.template.suppliers'),
    };
    return `${t('bulkImport.title')} - ${titles[importType]}`;
  };

  return (
    <Modal
      title={getTitle()}
      open={open}
      onCancel={handleClose}
      width={900}
      footer={
        step === 'complete' ? (
          <Button type="primary" onClick={handleClose}>
            {t('common.close')}
          </Button>
        ) : step === 'preview' ? (
          <Space>
            <Button onClick={handleClose}>{t('bulkImport.cancel')}</Button>
            <Button
              type="primary"
              onClick={handleImport}
              disabled={invalidCount > 0 || isObserverMode || importing}
              loading={importing}
            >
              {t('bulkImport.import')} ({validCount})
            </Button>
          </Space>
        ) : null
      }
    >
      {isObserverMode && (
        <Alert
          type="warning"
          message={t('factory.observerMode')}
          className="page-gap"
          showIcon
        />
      )}

      {step === 'upload' && (
        <div>
          {/* Template Download Section */}
          <div className="tpl-box">
            <Space>
              <Select
                value={templateLang}
                onChange={setTemplateLang}
                className="w-lang"
                options={[
                  { value: 'ko', label: t('bulkImport.korean') },
                  { value: 'vi', label: t('bulkImport.vietnamese') },
                ]}
              />
              <Button
                icon={<DownloadOutlined />}
                onClick={handleDownloadTemplate}
              >
                {t('bulkImport.downloadTemplate')}
              </Button>
            </Space>
          </div>

          {/* File Upload Section */}
          <Upload.Dragger
            accept=".xlsx,.xls"
            maxCount={1}
            showUploadList={false}
            beforeUpload={() => false}
            onChange={handleFileChange}
            disabled={isObserverMode}
          >
            <p className="ant-upload-drag-icon">
              <FileExcelOutlined className="big-ic ok" />
            </p>
            <p className="ant-upload-text">{t('bulkImport.dragDropText')}</p>
            <p className="ant-upload-hint">{t('bulkImport.supportedFormats')}</p>
          </Upload.Dragger>
        </div>
      )}

      {step === 'preview' && (
        <div>
          {error && (
            <Alert type="error" message={error} className="page-gap" showIcon closable onClose={() => setError(null)} />
          )}

          {/* Summary */}
          <div className="import-summary">
            <span>{t('bulkImport.summary.total')}: <strong>{validationResults.length}</strong></span>
            <span className="t-ok">{t('bulkImport.summary.valid')}: <strong>{validCount}</strong></span>
            <span className="t-danger">{t('bulkImport.summary.invalid')}: <strong>{invalidCount}</strong></span>
            {importType === 'inventory' && updateCount > 0 && (
              <>
                <span>{t('bulkImport.summary.toUpdate')}: <strong>{updateCount}</strong></span>
                <span>{t('bulkImport.summary.toInsert')}: <strong>{insertCount}</strong></span>
              </>
            )}
          </div>

          {/* Preview Table */}
          <Table
            columns={getColumns()}
            dataSource={validationResults}
            rowKey="rowIndex"
            size="small"
            scroll={{ y: 400 }}
            pagination={false}
          />
        </div>
      )}

      {step === 'importing' && (
        <div className="done-box">
          <Progress percent={importProgress} status="active" />
          <p>{t('bulkImport.importing')}</p>
        </div>
      )}

      {step === 'complete' && (
        <div className="done-box">
          <CheckCircleOutlined className="big-ic" />
          <p className="lead">{t('bulkImport.complete')}</p>
        </div>
      )}
    </Modal>
  );
};

export default BulkImportModal;
