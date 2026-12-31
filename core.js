(function initMetaHdCore(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.MetaHdCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function buildMetaHdCore() {
  "use strict";

  const ARCHIVE_ID_KEYS = [
    "ad_archive_id",
    "adArchiveId",
    "adArchiveID",
    "archive_id",
    "archiveId",
  ];
  const PAGE_NAME_KEYS = [
    "page_name",
    "pageName",
    "advertiser_name",
    "advertiserName",
  ];
  const PRIMARY_TEXT_KEYS = [
    "primary_text",
    "primaryText",
    "ad_creative_body",
    "adCreativeBody",
    "ad_creative_bodies",
    "adCreativeBodies",
    "body",
    "message",
  ];
  const TITLE_KEYS = [
    "link_title",
    "linkTitle",
    "ad_creative_link_title",
    "adCreativeLinkTitle",
    "ad_creative_link_titles",
    "adCreativeLinkTitles",
    "title",
  ];
  const DESCRIPTION_KEYS = [
    "link_description",
    "linkDescription",
    "ad_creative_link_description",
    "adCreativeLinkDescription",
    "ad_creative_link_descriptions",
    "adCreativeLinkDescriptions",
    "description",
  ];
  const CTA_TEXT_KEYS = [
    "cta_text",
    "ctaText",
    "call_to_action_text",
    "callToActionText",
    "call_to_action",
    "callToAction",
  ];
  const CTA_TYPE_KEYS = ["cta_type", "ctaType", "call_to_action_type", "callToActionType"];
  const LANDING_URL_KEYS = [
    "link_url",
    "linkUrl",
    "landing_page_url",
    "landingPageUrl",
    "website_url",
    "websiteUrl",
  ];
  const START_DATE_KEYS = [
    "start_date",
    "startDate",
    "ad_delivery_start_time",
    "adDeliveryStartTime",
    "start_time",
    "startTime",
  ];
  const AD_DETAIL_URL_KEYS = [
    "ad_library_url",
    "adLibraryUrl",
    "ad_detail_url",
    "adDetailUrl",
  ];
  const ASSET_ID_KEYS = ["video_id", "videoId", "asset_id", "assetId"];
  const HD_URL_KEYS = [
    "video_hd_url",
    "videoHdUrl",
    "video_url_high_quality",
    "browser_native_hd_url",
    "playable_url_quality_hd",
    "hd_url",
  ];
  const SD_URL_KEYS = [
    "video_sd_url",
    "videoSdUrl",
    "video_url",
    "browser_native_sd_url",
    "playable_url",
    "sd_url",
  ];

  function scalarString(value) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      return trimmed || null;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
    return null;
  }

  function finiteNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function uniqueStrings(...values) {
    const result = [];
    const seen = new Set();
    for (const value of values.flat()) {
      const scalar = scalarString(value);
      if (scalar && !seen.has(scalar)) {
        seen.add(scalar);
        result.push(scalar);
      }
    }
    return result;
  }

  function firstScalar(object, keys) {
    if (!object || typeof object !== "object") {
      return null;
    }
    for (const key of keys) {
      const value = scalarString(object[key]);
      if (value) {
        return value;
      }
    }
    return null;
  }

  function richText(value, depth = 0) {
    const scalar = scalarString(value);
    if (scalar) {
      return scalar;
    }
    if (!value || typeof value !== "object" || depth > 4) {
      return null;
    }
    if (Array.isArray(value)) {
      const parts = uniqueStrings(value.map((item) => richText(item, depth + 1)));
      return parts.length > 0 ? parts.join(" | ") : null;
    }
    for (const key of ["text", "value", "label", "name", "type"]) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        const nested = richText(value[key], depth + 1);
        if (nested) {
          return nested;
        }
      }
    }
    return null;
  }

  function firstRichText(object, keys) {
    if (!object || typeof object !== "object") {
      return null;
    }
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(object, key)) {
        continue;
      }
      const value = richText(object[key]);
      if (value) {
        return value;
      }
    }
    return null;
  }

  function isHttpUrl(value) {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }

  function normalizeMediaUrl(value) {
    if (!isHttpUrl(value)) {
      return "";
    }
    const parsed = new URL(value);
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  }

  function isFacebookVideoUrl(value) {
    try {
      const parsed = new URL(value);
      const hostname = parsed.hostname.toLowerCase();
      return (
        parsed.protocol === "https:" &&
        (hostname === "fbcdn.net" || hostname.endsWith(".fbcdn.net")) &&
        parsed.pathname.toLowerCase().endsWith(".mp4")
      );
    } catch {
      return false;
    }
  }

  function normalizeAssociation(value = {}) {
    return {
      adArchiveId: scalarString(value.adArchiveId) || null,
      pageName: scalarString(value.pageName) || null,
      primaryText: scalarString(value.primaryText) || null,
      title: scalarString(value.title) || null,
      description: scalarString(value.description) || null,
      ctaText: scalarString(value.ctaText) || null,
      ctaType: scalarString(value.ctaType) || null,
      landingUrl: isHttpUrl(value.landingUrl) ? scalarString(value.landingUrl) : null,
      startDate: scalarString(value.startDate) || null,
      adDetailUrl: isHttpUrl(value.adDetailUrl) ? scalarString(value.adDetailUrl) : null,
    };
  }

  function associationHasData(value) {
    return Object.values(normalizeAssociation(value)).some(Boolean);
  }

  function mergeAssociation(previous = {}, current = {}) {
    const left = normalizeAssociation(previous);
    const right = normalizeAssociation(current);
    const result = {};
    for (const key of Object.keys(left)) {
      result[key] = right[key] || left[key] || null;
    }
    return result;
  }

  function associationKey(value) {
    const association = normalizeAssociation(value);
    if (association.adArchiveId) {
      return `ad:${association.adArchiveId}`;
    }
    return `anonymous:${[
      association.pageName,
      association.primaryText,
      association.title,
      association.landingUrl,
      association.startDate,
    ]
      .map((part) => part || "")
      .join("\u001f")}`;
  }

  function mergeAssociations(...lists) {
    const result = [];
    const indexes = new Map();
    for (const candidate of lists.flat()) {
      if (!candidate || typeof candidate !== "object" || !associationHasData(candidate)) {
        continue;
      }
      const normalized = normalizeAssociation(candidate);
      const key = associationKey(normalized);
      if (indexes.has(key)) {
        const index = indexes.get(key);
        result[index] = mergeAssociation(result[index], normalized);
      } else {
        indexes.set(key, result.length);
        result.push(normalized);
      }
    }
    return result;
  }

  function associationPatch(value) {
    return normalizeAssociation({
      adArchiveId: firstScalar(value, ARCHIVE_ID_KEYS),
      pageName: firstScalar(value, PAGE_NAME_KEYS),
      primaryText: firstRichText(value, PRIMARY_TEXT_KEYS),
      title: firstRichText(value, TITLE_KEYS),
      description: firstRichText(value, DESCRIPTION_KEYS),
      ctaText: firstRichText(value, CTA_TEXT_KEYS),
      ctaType: firstRichText(value, CTA_TYPE_KEYS),
      landingUrl: firstRichText(value, LANDING_URL_KEYS),
      startDate: firstRichText(value, START_DATE_KEYS),
      adDetailUrl: firstRichText(value, AD_DETAIL_URL_KEYS),
    });
  }

  function recordAdAssociations(record) {
    if (!record || typeof record !== "object") {
      return [];
    }
    const associations = Array.isArray(record.associations) ? [...record.associations] : [];
    const adArchiveIds = uniqueStrings(record.adArchiveIds || [], record.adArchiveId);
    const pageNames = uniqueStrings(record.pageNames || [], record.pageName);
    const directId = scalarString(record.adArchiveId);
    if (adArchiveIds.length > 0) {
      adArchiveIds.forEach((adArchiveId, index) => {
        const ownsDirectCopy = !directId || directId === adArchiveId;
        associations.push({
          adArchiveId,
          pageName: pageNames[index] || record.pageName || pageNames[0] || null,
          primaryText: ownsDirectCopy ? record.primaryText : null,
          title: ownsDirectCopy ? record.title : null,
          description: ownsDirectCopy ? record.description : null,
          ctaText: ownsDirectCopy ? record.ctaText : null,
          ctaType: ownsDirectCopy ? record.ctaType : null,
          landingUrl: ownsDirectCopy ? record.landingUrl : null,
          startDate: ownsDirectCopy ? record.startDate : null,
          adDetailUrl: ownsDirectCopy ? record.adDetailUrl : null,
        });
      });
    } else if (
      record.pageName ||
      record.primaryText ||
      record.title ||
      record.description ||
      record.ctaText ||
      record.landingUrl ||
      record.startDate ||
      record.adDetailUrl
    ) {
      associations.push({
        pageName: record.pageName,
        primaryText: record.primaryText,
        title: record.title,
        description: record.description,
        ctaText: record.ctaText,
        ctaType: record.ctaType,
        landingUrl: record.landingUrl,
        startDate: record.startDate,
        adDetailUrl: record.adDetailUrl,
      });
    }
    return mergeAssociations(associations);
  }

  function collectMediaRecords(payload, options = {}) {
    const capturedAt = options.capturedAt || null;
    const records = [];
    const seenObjects = new WeakSet();

    function visit(value, inheritedContext) {
      if (!value || typeof value !== "object") {
        return;
      }
      if (seenObjects.has(value)) {
        return;
      }
      seenObjects.add(value);

      if (Array.isArray(value)) {
        for (const item of value) {
          visit(item, inheritedContext);
        }
        return;
      }

      const association = mergeAssociation(
        inheritedContext.association,
        associationPatch(value),
      );
      const context = {
        association,
        assetId: firstScalar(value, ASSET_ID_KEYS) || inheritedContext.assetId || null,
      };
      const hdUrl = firstScalar(value, HD_URL_KEYS);
      const sdUrl = firstScalar(value, SD_URL_KEYS);

      if ((hdUrl && isHttpUrl(hdUrl)) || (sdUrl && isHttpUrl(sdUrl))) {
        records.push({
          adArchiveId: association.adArchiveId,
          assetId: context.assetId,
          pageName: association.pageName,
          primaryText: association.primaryText,
          title: association.title,
          description: association.description,
          ctaText: association.ctaText,
          ctaType: association.ctaType,
          landingUrl: association.landingUrl,
          startDate: association.startDate,
          associations: associationHasData(association) ? [association] : [],
          hdUrl: hdUrl && isHttpUrl(hdUrl) ? hdUrl : null,
          sdUrl: sdUrl && isHttpUrl(sdUrl) ? sdUrl : null,
          capturedAt,
        });
      }

      for (const child of Object.values(value)) {
        if (child && typeof child === "object") {
          visit(child, context);
        }
      }
    }

    visit(payload, { association: normalizeAssociation(), assetId: null });
    return mergeRecords([], records);
  }

  function stripJsonGuard(text) {
    return text
      .trim()
      .replace(/^for\s*\(\s*;;\s*\)\s*;?\s*/, "")
      .replace(/^\)\]\}',?\s*/, "");
  }

  function parseGraphQLText(text) {
    if (typeof text !== "string" || !text.trim()) {
      return [];
    }

    const cleaned = stripJsonGuard(text);
    try {
      return [JSON.parse(cleaned)];
    } catch {
      // Batched GraphQL responses can contain one JSON value per line.
    }

    const payloads = [];
    for (const rawLine of cleaned.split(/\r?\n/)) {
      const line = stripJsonGuard(rawLine);
      if (!line || (!line.startsWith("{") && !line.startsWith("["))) {
        continue;
      }
      try {
        payloads.push(JSON.parse(line));
      } catch {
        // Ignore multipart boundaries and incomplete streaming chunks.
      }
    }
    return payloads;
  }

  function decodeJsonStringFragment(value) {
    try {
      return JSON.parse(`"${value.replace(/"/g, '\\"')}"`);
    } catch {
      return value
        .replace(/\\\//g, "/")
        .replace(/\\u0026/gi, "&")
        .replace(/\\u003d/gi, "=");
    }
  }

  function regexUrls(text, keys) {
    const alternation = keys.map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
    const expression = new RegExp(
      `(?:${alternation})\\s*(?:\\\\?")?\\s*:\\s*\\\\?"((?:\\\\.|[^"\\\\])*)\\\\?"`,
      "gi",
    );
    const urls = [];
    let match;
    while ((match = expression.exec(text)) !== null) {
      const decoded = decodeJsonStringFragment(match[1]);
      if (isHttpUrl(decoded)) {
        urls.push(decoded);
      }
    }
    return urls;
  }

  function extractMediaRecordsFromText(text, options = {}) {
    const parsed = parseGraphQLText(text);
    if (parsed.length > 0) {
      return mergeRecords(
        [],
        parsed.flatMap((payload) => collectMediaRecords(payload, options)),
      );
    }

    const capturedAt = options.capturedAt || null;
    const hdUrls = regexUrls(text, HD_URL_KEYS);
    const sdUrls = regexUrls(text, SD_URL_KEYS);
    const records = [];

    for (const hdUrl of hdUrls) {
      records.push({
        adArchiveId: null,
        assetId: null,
        pageName: null,
        hdUrl,
        sdUrl: null,
        capturedAt,
      });
    }
    for (const sdUrl of sdUrls) {
      records.push({
        adArchiveId: null,
        assetId: null,
        pageName: null,
        hdUrl: null,
        sdUrl,
        capturedAt,
      });
    }
    return mergeRecords([], records);
  }

  function recordKey(record) {
    const hdKey = normalizeMediaUrl(record && record.hdUrl);
    if (hdKey) {
      return `hd:${hdKey}`;
    }
    const asset = scalarString(record && record.assetId);
    if (asset) {
      return `asset:${asset}`;
    }
    const sdKey = normalizeMediaUrl(record && record.sdUrl);
    if (sdKey) {
      return `sd:${sdKey}`;
    }
    const archive = scalarString(record && record.adArchiveId) || "unknown-ad";
    return `id:${archive}:unknown-asset`;
  }

  function mergeRecords(existing, incoming) {
    const merged = [];
    const byAsset = new Map();
    const byHdUrl = new Map();
    const bySdUrl = new Map();

    function normalizeRecord(record) {
      const associations = recordAdAssociations(record);
      const adArchiveIds = uniqueStrings(
        record.adArchiveIds || [],
        record.adArchiveId,
        associations.map((association) => association.adArchiveId),
      );
      const assetIds = uniqueStrings(record.assetIds || [], record.assetId);
      const pageNames = uniqueStrings(
        record.pageNames || [],
        record.pageName,
        associations.map((association) => association.pageName),
      );
      return {
        adArchiveId: adArchiveIds[0] || null,
        adArchiveIds,
        assetId: assetIds[0] || null,
        assetIds,
        pageName: pageNames[0] || null,
        pageNames,
        hdUrl: scalarString(record.hdUrl) || null,
        sdUrl: scalarString(record.sdUrl) || null,
        capturedAt: scalarString(record.capturedAt) || null,
        width: finiteNumber(record.width),
        height: finiteNumber(record.height),
        durationSeconds: finiteNumber(record.durationSeconds),
        metadataStatus: ["pending", "ready", "failed"].includes(record.metadataStatus)
          ? record.metadataStatus
          : null,
        associations,
      };
    }

    function mergePair(previous, current) {
      const associations = mergeAssociations(previous.associations, current.associations);
      const adArchiveIds = uniqueStrings(
        previous.adArchiveIds,
        current.adArchiveIds,
        associations.map((association) => association.adArchiveId),
      );
      const assetIds = uniqueStrings(previous.assetIds, current.assetIds);
      const pageNames = uniqueStrings(
        previous.pageNames,
        current.pageNames,
        associations.map((association) => association.pageName),
      );
      const previousMetadataReady = previous.metadataStatus === "ready";
      const currentHasDimensions = Boolean(current.width && current.height);
      return {
        adArchiveId: adArchiveIds[0] || null,
        adArchiveIds,
        assetId: assetIds[0] || null,
        assetIds,
        pageName: pageNames[0] || null,
        pageNames,
        hdUrl: current.hdUrl || previous.hdUrl || null,
        sdUrl: current.sdUrl || previous.sdUrl || null,
        capturedAt: current.capturedAt || previous.capturedAt || null,
        width: currentHasDimensions ? current.width : previous.width,
        height: currentHasDimensions ? current.height : previous.height,
        durationSeconds:
          current.durationSeconds || (previousMetadataReady ? previous.durationSeconds : null),
        metadataStatus: currentHasDimensions
          ? "ready"
          : previousMetadataReady
            ? "ready"
            : current.metadataStatus || previous.metadataStatus || null,
        associations,
      };
    }

    function identityEntries(record) {
      const identities = [];
      for (const assetId of record.assetIds || []) {
        identities.push([byAsset, assetId]);
      }
      const hdKey = normalizeMediaUrl(record.hdUrl);
      if (hdKey) {
        identities.push([byHdUrl, hdKey]);
      }
      const sdKey = normalizeMediaUrl(record.sdUrl);
      if (sdKey) {
        identities.push([bySdUrl, sdKey]);
      }
      return identities;
    }

    for (const record of [...(existing || []), ...(incoming || [])]) {
      if (!record || typeof record !== "object") {
        continue;
      }
      const normalized = normalizeRecord(record);
      const candidateIndexes = new Set();
      for (const [indexMap, identity] of identityEntries(normalized)) {
        if (indexMap.has(identity)) {
          candidateIndexes.add(indexMap.get(identity));
        }
      }

      let targetIndex;
      if (candidateIndexes.size === 0) {
        targetIndex = merged.length;
        merged.push(normalized);
      } else {
        targetIndex = Math.min(...candidateIndexes);
        let combined = merged[targetIndex] || normalizeRecord({});
        for (const candidateIndex of candidateIndexes) {
          if (candidateIndex !== targetIndex && merged[candidateIndex]) {
            combined = mergePair(combined, merged[candidateIndex]);
            merged[candidateIndex] = null;
          }
        }
        merged[targetIndex] = mergePair(combined, normalized);
        for (const indexMap of [byAsset, byHdUrl, bySdUrl]) {
          for (const [identity, mappedIndex] of indexMap.entries()) {
            if (candidateIndexes.has(mappedIndex)) {
              indexMap.set(identity, targetIndex);
            }
          }
        }
      }

      for (const candidateIndex of candidateIndexes) {
        const candidate = merged[candidateIndex];
        if (candidate) {
          for (const [indexMap, identity] of identityEntries(candidate)) {
            indexMap.set(identity, targetIndex);
          }
        }
      }
      for (const [indexMap, identity] of identityEntries(merged[targetIndex])) {
        indexMap.set(identity, targetIndex);
      }
    }
    return merged.filter(Boolean);
  }

  function classifyMediaQuality(value) {
    const width = finiteNumber(value && value.width);
    const height = finiteNumber(value && value.height);
    if (!width || !height) {
      return { id: "unknown", label: "待检测", rank: 0 };
    }
    const shortEdge = Math.min(width, height);
    if (shortEdge >= 720) {
      return { id: "hd", label: "真高清", rank: 3 };
    }
    if (shortEdge >= 540) {
      return { id: "medium", label: "Meta 中画质", rank: 2 };
    }
    return { id: "sd", label: "标清", rank: 1 };
  }

  function meetsMinimumQuality(value, minimum = "source") {
    if (minimum === "source") {
      return true;
    }
    const requiredRank = minimum === "hd" ? 3 : minimum === "medium" ? 2 : 0;
    return classifyMediaQuality(value).rank >= requiredRank;
  }

  function classifyOrientation(value) {
    const width = finiteNumber(value && value.width);
    const height = finiteNumber(value && value.height);
    if (!width || !height) {
      return { id: "unknown", label: "待检测" };
    }
    const ratio = width / height;
    if (ratio >= 0.9 && ratio <= 1.1) {
      return { id: "square", label: "方形" };
    }
    return ratio > 1
      ? { id: "landscape", label: "横屏" }
      : { id: "portrait", label: "竖屏" };
  }

  function csvEscape(value) {
    let text = value === null || value === undefined ? "" : String(value);
    if (/^[=+\-@]/.test(text)) {
      text = `'${text}`;
    }
    if (/[",\r\n]/.test(text)) {
      return `"${text.replaceAll('"', '""')}"`;
    }
    return text;
  }

  function buildCsvManifest(records) {
    const headers = [
      "文件名",
      "广告编号",
      "广告主",
      "主文案",
      "标题",
      "描述",
      "CTA文字",
      "落地页",
      "投放开始日期",
      "广告详情链接",
      "素材编号",
      "分辨率",
      "画质",
      "画幅",
      "时长秒",
      "复制/复用素材",
      "复用广告数",
      "同素材广告编号",
      "广告关联素材数",
      "捕获时间",
      "下载状态",
      "失败原因",
      "Meta源地址",
    ];
    const rows = [headers];
    const input = Array.isArray(records) ? records : [];
    const materialCountByAd = new Map();
    for (const record of input) {
      for (const adArchiveId of recordAdArchiveIds(record)) {
        materialCountByAd.set(adArchiveId, (materialCountByAd.get(adArchiveId) || 0) + 1);
      }
    }
    for (const record of input) {
      const archiveIds = recordAdArchiveIds(record);
      const associations = recordAdAssociations(record);
      const quality = classifyMediaQuality(record);
      const orientation = classifyOrientation(record);
      const dimensions =
        record.width && record.height ? `${record.width}x${record.height}` : "待检测";
      const rowAssociations = associations.length > 0 ? associations : [normalizeAssociation()];
      for (const association of rowAssociations) {
        const adArchiveId = association.adArchiveId || "";
        rows.push([
          record.filename || "",
          adArchiveId,
          association.pageName || record.pageName || "",
          association.primaryText || "",
          association.title || "",
          association.description || "",
          association.ctaText || association.ctaType || "",
          association.landingUrl || "",
          association.startDate || "",
          association.adDetailUrl ||
            (adArchiveId
              ? `https://www.facebook.com/ads/library/?id=${encodeURIComponent(adArchiveId)}`
              : ""),
          record.assetId || "",
          dimensions,
          quality.label,
          orientation.label,
          record.durationSeconds || "",
          archiveIds.length > 1 ? "是" : "否",
          archiveIds.length,
          archiveIds.join(" | "),
          adArchiveId ? materialCountByAd.get(adArchiveId) || 0 : 0,
          record.capturedAt || "",
          record.downloadStatus || "未下载",
          record.downloadError || "",
          record.hdUrl || "",
        ]);
      }
    }
    return `\uFEFF${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
  }

  function recordAdArchiveIds(record) {
    return uniqueStrings(
      record && record.adArchiveIds,
      record && record.adArchiveId,
      recordAdAssociations(record).map((association) => association.adArchiveId),
    );
  }

  function hasAdArchiveId(record) {
    return recordAdArchiveIds(record).length > 0;
  }

  function materialUnitKey(record, association = null, mode = "unique") {
    const mediaKey = recordKey(record);
    const adArchiveId = scalarString(association && association.adArchiveId);
    return mode === "per-ad" && adArchiveId
      ? `ad:${adArchiveId}|${mediaKey}`
      : `media:${mediaKey}`;
  }

  function buildMaterialUnits(records, mode = "unique") {
    const normalizedMode = mode === "per-ad" ? "per-ad" : "unique";
    const units = [];
    for (const record of Array.isArray(records) ? records : []) {
      if (!record || !isFacebookVideoUrl(record.hdUrl)) continue;
      const associations = recordAdAssociations(record).filter(
        (association) => Boolean(association.adArchiveId),
      );
      if (normalizedMode === "per-ad" && associations.length > 0) {
        const seen = new Set();
        for (const association of associations) {
          if (seen.has(association.adArchiveId)) continue;
          seen.add(association.adArchiveId);
          units.push({
            key: materialUnitKey(record, association, normalizedMode),
            mode: normalizedMode,
            record,
            association,
            adArchiveId: association.adArchiveId,
            adArchiveIds: [association.adArchiveId],
            selectable: true,
          });
        }
        continue;
      }

      const association = associations[0] || null;
      units.push({
        key: materialUnitKey(record, association, "unique"),
        mode: normalizedMode,
        record,
        association,
        adArchiveId: association && association.adArchiveId,
        adArchiveIds: recordAdArchiveIds(record),
        selectable: associations.length > 0,
      });
    }
    return units;
  }

  function materialUnitSearchText(unit) {
    const record = unit && unit.record ? unit.record : {};
    const association = unit && unit.association ? unit.association : {};
    return [
      ...(unit && unit.adArchiveIds ? unit.adArchiveIds : []),
      record.adArchiveId,
      record.pageName,
      association.pageName,
      association.primaryText,
      association.title,
      association.description,
      record.assetId,
      record.width && record.height ? `${record.width}x${record.height}` : "",
    ]
      .filter(Boolean)
      .join(" ")
      .normalize("NFKC")
      .toLowerCase();
  }

  function filterMaterialUnits(units, options = {}) {
    const query = String(options.query || "").trim().normalize("NFKC").toLowerCase();
    const filter = String(options.filter || "all");
    const selectedKeys = options.selectedKeys instanceof Set
      ? options.selectedKeys
      : new Set(options.selectedKeys || []);
    return (Array.isArray(units) ? units : []).filter((unit) => {
      const record = unit.record || {};
      const quality = classifyMediaQuality(record).id;
      const archiveIds = unit.adArchiveIds || [];
      const selected = selectedKeys.has(unit.key);
      if (query && !materialUnitSearchText(unit).includes(query)) return false;
      if (filter === "selected" && !selected) return false;
      if (filter === "unselected" && selected) return false;
      if (filter === "hd" && quality !== "hd") return false;
      if (filter === "medium" && !["hd", "medium"].includes(quality)) return false;
      if (filter === "reused" && archiveIds.length < 2) return false;
      if (filter === "unlinked" && unit.selectable) return false;
      return true;
    });
  }

  function buildSelectedDownloadRecords(records, selectedKeys, mode = "unique", minimum = "source") {
    const selected = selectedKeys instanceof Set ? selectedKeys : new Set(selectedKeys || []);
    return buildMaterialUnits(records, mode)
      .filter((unit) => unit.selectable && selected.has(unit.key))
      .filter((unit) => meetsMinimumQuality(unit.record, minimum))
      .map((unit) => {
        if (unit.mode !== "per-ad") {
          return { ...unit.record, downloadMode: "unique", downloadUnitKey: unit.key };
        }
        const association = unit.association;
        return {
          ...unit.record,
          adArchiveId: association.adArchiveId,
          adArchiveIds: [association.adArchiveId],
          reuseAdCount: recordAdArchiveIds(unit.record).length,
          pageName: association.pageName || unit.record.pageName || null,
          associations: [association],
          downloadMode: "per-ad",
          downloadUnitKey: unit.key,
        };
      });
  }

  function summarizeRecords(records, pageAdIds = new Set()) {
    const input = Array.isArray(records) ? records : [];
    const pageIds = pageAdIds instanceof Set ? pageAdIds : new Set(pageAdIds || []);
    const associatedIds = new Set();
    let unassociatedMediaCount = 0;
    let reusedMediaCount = 0;

    for (const record of input) {
      const ids = recordAdArchiveIds(record);
      if (ids.length === 0) {
        unassociatedMediaCount += 1;
      }
      if (ids.length > 1) {
        reusedMediaCount += 1;
      }
      for (const id of ids) {
        associatedIds.add(id);
      }
    }

    let linkedPageAdCount = 0;
    for (const id of associatedIds) {
      if (pageIds.has(id)) {
        linkedPageAdCount += 1;
      }
    }

    return {
      pageAdCount: pageIds.size,
      uniqueHdCount: input.filter((record) => isFacebookVideoUrl(record && record.hdUrl)).length,
      sdOnlyCount: input.filter(
        (record) =>
          !isFacebookVideoUrl(record && record.hdUrl) &&
          isFacebookVideoUrl(record && record.sdUrl),
      ).length,
      linkedAdCount: associatedIds.size,
      linkedPageAdCount,
      unassociatedMediaCount,
      reusedMediaCount,
    };
  }

  function sanitizeFilename(value, maxLength = 120) {
    const input = scalarString(value) || "untitled";
    let output = input
      .normalize("NFKC")
      .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
      .replace(/\s+/g, " ")
      .replace(/[. ]+$/g, "")
      .trim();
    if (!output) {
      output = "untitled";
    }
    if (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:[ _.]|$)/i.test(output)) {
      output = `_${output}`;
    }
    return output.slice(0, Math.max(1, maxLength));
  }

  function shortHash(value) {
    const text = String(value || "");
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36).padStart(7, "0").slice(0, 7);
  }

  function buildDownloadFilename(record = {}, index = 0, options = {}) {
    const dateStamp =
      scalarString(options.dateStamp) ||
      new Date().toISOString().slice(0, 10);
    const archiveId = scalarString(record.adArchiveId);
    if (!archiveId) {
      throw new Error("缺少资料库编号，禁止生成下载文件名。");
    }
    const advertiser = sanitizeFilename(record.pageName || "Meta-Ad", 54);
    const reuseAdCount = Math.max(
      1,
      Number.isFinite(Number(record.reuseAdCount))
        ? Number(record.reuseAdCount)
        : recordAdArchiveIds(record).length,
    );
    const reuseLabel = `复用广告数${reuseAdCount}条`;
    const suffix = String(Number(index) + 1).padStart(3, "0");
    const dimensions =
      record.width && record.height ? `${record.width}x${record.height}` : "SIZE-UNKNOWN";
    return `Meta-Ad-Library-Source/${dateStamp}/${archiveId}_${advertiser}_${reuseLabel}_${suffix}_${dimensions}.mp4`;
  }

  return Object.freeze({
    buildCsvManifest,
    buildMaterialUnits,
    buildDownloadFilename,
    classifyMediaQuality,
    classifyOrientation,
    collectMediaRecords,
    extractMediaRecordsFromText,
    filterMaterialUnits,
    isFacebookVideoUrl,
    meetsMinimumQuality,
    mergeRecords,
    normalizeMediaUrl,
    parseGraphQLText,
    recordAdAssociations,
    recordAdArchiveIds,
    materialUnitKey,
    recordKey,
    hasAdArchiveId,
    buildSelectedDownloadRecords,
    sanitizeFilename,
    shortHash,
    summarizeRecords,
  });
});
