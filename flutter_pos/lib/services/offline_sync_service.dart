import 'dart:convert';
import 'dart:io';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'api_service.dart';

class OfflineSyncService {
  static const String _pendingTransactionsKey = 'pending_transactions';
  static const String _pendingProductsKey = 'pending_products';
  static const String _pendingCustomersKey = 'pending_customers';
  static const String _lastSyncKey = 'last_sync_timestamp';
  static const String _catalogVersionKey = 'catalog_version';

  final SharedPreferences _prefs;
  final ApiService _apiService;
  final Connectivity _connectivity = Connectivity();

  OfflineSyncService(this._prefs, this._apiService);

  // Queue data for offline sync
  Future<void> queueForSync(String entityType, String operation, Map<String, dynamic> data) async {
    final key = _getQueueKey(entityType);
    final existingData = _prefs.getString(key) ?? '[]';
    final List<dynamic> queue = json.decode(existingData);
    
    final queueItem = {
      'id': DateTime.now().millisecondsSinceEpoch.toString(),
      'entityType': entityType,
      'operation': operation, // 'create', 'update', 'delete'
      'data': data,
      'timestamp': DateTime.now().toIso8601String(),
      'retryCount': 0,
    };
    
    queue.add(queueItem);
    await _prefs.setString(key, json.encode(queue));
  }

  // Get pending sync items
  Future<List<Map<String, dynamic>>> getPendingItems(String entityType) async {
    final key = _getQueueKey(entityType);
    final existingData = _prefs.getString(key) ?? '[]';
    return List<Map<String, dynamic>>.from(json.decode(existingData));
  }

  // Check if device is online
  Future<bool> isOnline() async {
    try {
      final connectivityResult = await _connectivity.checkConnectivity();
      if (connectivityResult == ConnectivityResult.none) {
        return false;
      }
      
      // Test actual internet connectivity
      final result = await InternetAddress.lookup('google.com');
      return result.isNotEmpty && result[0].rawAddress.isNotEmpty;
    } catch (e) {
      return false;
    }
  }

  // Auto sync if online
  Future<void> autoSync() async {
    if (await isOnline()) {
      await syncAll();
    }
  }

  // Manual sync trigger
  Future<SyncResult> syncAll() async {
    if (!(await isOnline())) {
      return SyncResult(success: false, message: 'No internet connection');
    }

    try {
      int totalSynced = 0;
      int totalFailed = 0;

      // Sync different entity types
      final transactionResult = await _syncEntityType('transaction');
      final productResult = await _syncEntityType('product');
      final customerResult = await _syncEntityType('customer');

      totalSynced += transactionResult.synced;
      totalFailed += transactionResult.failed;
      totalSynced += productResult.synced;
      totalFailed += productResult.failed;
      totalSynced += customerResult.synced;
      totalFailed += customerResult.failed;

      // Update last sync timestamp
      await _prefs.setString(_lastSyncKey, DateTime.now().toIso8601String());

      return SyncResult(
        success: totalFailed == 0,
        message: 'Synced $totalSynced items${totalFailed > 0 ? ', $totalFailed failed' : ''}',
        synced: totalSynced,
        failed: totalFailed,
      );
    } catch (e) {
      return SyncResult(success: false, message: 'Sync failed: $e');
    }
  }

  // Sync specific entity type
  Future<EntitySyncResult> _syncEntityType(String entityType) async {
    final pendingItems = await getPendingItems(entityType);
    int synced = 0;
    int failed = 0;

    for (final item in List.from(pendingItems)) {
      try {
        final success = await _syncSingleItem(entityType, item);
        if (success) {
          await _removeFromQueue(entityType, item['id']);
          synced++;
        } else {
          failed++;
          // Increment retry count
          item['retryCount'] = (item['retryCount'] ?? 0) + 1;
          if (item['retryCount'] >= 3) {
            // Remove after 3 failed attempts
            await _removeFromQueue(entityType, item['id']);
          }
        }
      } catch (e) {
        failed++;
      }
    }

    return EntitySyncResult(synced: synced, failed: failed);
  }

  // Sync individual item
  Future<bool> _syncSingleItem(String entityType, Map<String, dynamic> item) async {
    try {
      final operation = item['operation'];
      final data = item['data'];

      switch (entityType) {
        case 'transaction':
          if (operation == 'create') {
            final response = await _apiService.post('/api/transactions', data);
            return response.isSuccess;
          }
          break;
        case 'product':
          if (operation == 'create') {
            final response = await _apiService.post('/api/products', data);
            return response.isSuccess;
          } else if (operation == 'update') {
            final response = await _apiService.put('/api/products/${data['id']}', data);
            return response.isSuccess;
          }
          break;
        case 'customer':
          if (operation == 'create') {
            final response = await _apiService.post('/api/customers', data);
            return response.isSuccess;
          }
          break;
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  // Remove item from sync queue
  Future<void> _removeFromQueue(String entityType, String itemId) async {
    final key = _getQueueKey(entityType);
    final existingData = _prefs.getString(key) ?? '[]';
    final List<dynamic> queue = json.decode(existingData);
    
    queue.removeWhere((item) => item['id'] == itemId);
    await _prefs.setString(key, json.encode(queue));
  }

  // Get queue key for entity type
  String _getQueueKey(String entityType) {
    switch (entityType) {
      case 'transaction':
        return _pendingTransactionsKey;
      case 'product':
        return _pendingProductsKey;
      case 'customer':
        return _pendingCustomersKey;
      default:
        return 'pending_$entityType';
    }
  }

  // Get last sync time
  Future<DateTime?> getLastSyncTime() async {
    final lastSyncStr = _prefs.getString(_lastSyncKey);
    if (lastSyncStr != null) {
      return DateTime.parse(lastSyncStr);
    }
    return null;
  }

  // Get pending count for display
  Future<int> getPendingCount() async {
    final transactions = await getPendingItems('transaction');
    final products = await getPendingItems('product');
    final customers = await getPendingItems('customer');
    return transactions.length + products.length + customers.length;
  }

  // Check for catalog updates
  Future<bool> checkForCatalogUpdates() async {
    if (!(await isOnline())) return false;

    try {
      final response = await _apiService.get('/api/catalog/version');
      if (response.isSuccess) {
        final serverVersion = response.data['version'];
        final localVersion = _prefs.getString(_catalogVersionKey) ?? '0';
        return serverVersion != localVersion;
      }
    } catch (e) {
      // Ignore errors for now
    }
    return false;
  }

  // Download catalog updates
  Future<bool> downloadCatalogUpdates() async {
    if (!(await isOnline())) return false;

    try {
      final response = await _apiService.get('/api/catalog/sync');
      if (response.isSuccess) {
        final catalogData = response.data;
        
        // Store products locally
        if (catalogData['products'] != null) {
          await _prefs.setString('offline_products', json.encode(catalogData['products']));
        }
        
        // Store categories locally
        if (catalogData['categories'] != null) {
          await _prefs.setString('offline_categories', json.encode(catalogData['categories']));
        }
        
        // Update version
        if (catalogData['version'] != null) {
          await _prefs.setString(_catalogVersionKey, catalogData['version']);
        }
        
        return true;
      }
    } catch (e) {
      // Ignore errors for now
    }
    return false;
  }

  // Clear all offline data
  Future<void> clearOfflineData() async {
    await _prefs.remove(_pendingTransactionsKey);
    await _prefs.remove(_pendingProductsKey);
    await _prefs.remove(_pendingCustomersKey);
    await _prefs.remove('offline_products');
    await _prefs.remove('offline_categories');
    await _prefs.remove(_lastSyncKey);
    await _prefs.remove(_catalogVersionKey);
  }
}

class SyncResult {
  final bool success;
  final String message;
  final int synced;
  final int failed;

  SyncResult({
    required this.success,
    required this.message,
    this.synced = 0,
    this.failed = 0,
  });
}

class EntitySyncResult {
  final int synced;
  final int failed;

  EntitySyncResult({required this.synced, required this.failed});
}