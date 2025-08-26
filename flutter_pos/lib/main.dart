import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'services/api_service.dart';
import 'services/auth_service.dart';
import 'services/product_service.dart';
import 'services/transaction_service.dart';
import 'services/offline_sync_service.dart';
import 'services/offline_cart_service.dart';
import 'screens/auth/login_screen.dart';
import 'screens/main/main_screen.dart';
import 'theme/app_theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  runApp(TuckShopPOSApp(prefs: prefs));
}

class TuckShopPOSApp extends StatelessWidget {
  final SharedPreferences prefs;

  const TuckShopPOSApp({Key? key, required this.prefs}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<SharedPreferences>.value(value: prefs),
        Provider<ApiService>(create: (_) => ApiService()),
        ChangeNotifierProvider<AuthService>(
          create: (context) => AuthService(
            context.read<ApiService>(),
            context.read<SharedPreferences>(),
          ),
        ),
        ChangeNotifierProvider<ProductService>(
          create: (context) => ProductService(context.read<ApiService>()),
        ),
        ChangeNotifierProvider<TransactionService>(
          create: (context) => TransactionService(context.read<ApiService>()),
        ),
        Provider<OfflineSyncService>(
          create: (context) => OfflineSyncService(
            context.read<SharedPreferences>(),
            context.read<ApiService>(),
          ),
        ),
        ChangeNotifierProvider<OfflineCartService>(
          create: (context) => OfflineCartService(
            context.read<SharedPreferences>(),
            context.read<OfflineSyncService>(),
            context.read<ApiService>(),
          ),
        ),
      ],
      child: MaterialApp(
        title: 'TuckShop POS',
        theme: AppTheme.lightTheme,
        darkTheme: AppTheme.darkTheme,
        themeMode: ThemeMode.system,
        home: Consumer<AuthService>(
          builder: (context, authService, _) {
            if (authService.isLoading) {
              return const Scaffold(
                body: Center(child: CircularProgressIndicator()),
              );
            }
            return authService.isAuthenticated
                ? const MainScreen()
                : const LoginScreen();
          },
        ),
        debugShowCheckedModeBanner: false,
      ),
    );
  }
}