import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api_service.dart';

class User {
  final String id;
  final String username;
  final String? firstName;
  final String? lastName;
  final String role;
  final String? email;

  User({
    required this.id,
    required this.username,
    this.firstName,
    this.lastName,
    required this.role,
    this.email,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'],
      username: json['username'],
      firstName: json['firstName'],
      lastName: json['lastName'],
      role: json['role'],
      email: json['email'],
    );
  }

  String get displayName {
    if (firstName != null && lastName != null) {
      return '$firstName $lastName';
    }
    return username;
  }
}

class AuthService extends ChangeNotifier {
  final ApiService _apiService;
  final SharedPreferences _prefs;

  User? _user;
  bool _isLoading = true;

  AuthService(this._apiService, this._prefs) {
    _checkExistingAuth();
  }

  User? get user => _user;
  bool get isAuthenticated => _user != null;
  bool get isLoading => _isLoading;

  Future<void> _checkExistingAuth() async {
    final token = _prefs.getString('auth_token');
    if (token != null) {
      _apiService.setAuthToken(token);
      await _getCurrentUser();
    }
    _isLoading = false;
    notifyListeners();
  }

  Future<bool> login(String username, String password) async {
    _isLoading = true;
    notifyListeners();

    final response = await _apiService.post('/api/auth/login', {
      'username': username,
      'password': password,
    });

    if (response.isSuccess) {
      final token = response.data['token'];
      await _prefs.setString('auth_token', token);
      _apiService.setAuthToken(token);
      
      final userResponse = await _getCurrentUser();
      _isLoading = false;
      notifyListeners();
      return userResponse;
    }

    _isLoading = false;
    notifyListeners();
    return false;
  }

  Future<bool> registerBusinessOwner(Map<String, dynamic> userData, Map<String, dynamic> shopData) async {
    _isLoading = true;
    notifyListeners();

    final response = await _apiService.post('/api/auth/register-shop-owner', {
      'user': userData,
      'shop': shopData,
    });

    if (response.isSuccess) {
      final token = response.data['token'];
      await _prefs.setString('auth_token', token);
      _apiService.setAuthToken(token);
      
      _user = User.fromJson(response.data['user']);
      _isLoading = false;
      notifyListeners();
      return true;
    }

    _isLoading = false;
    notifyListeners();
    return false;
  }

  // Check if user is business owner (can manage branches)
  bool get isBusinessOwner => _user?.role == 'business_owner';
  
  // Check if user is branch staff (manager/cashier)
  bool get isBranchStaff => _user?.role == 'branch_manager' || _user?.role == 'cashier';
  
  // Check if user is admin
  bool get isAdmin => _user?.role == 'admin';

  Future<bool> _getCurrentUser() async {
    final response = await _apiService.get('/api/auth/me');
    
    if (response.isSuccess) {
      _user = User.fromJson(response.data);
      return true;
    }
    return false;
  }

  Future<void> logout() async {
    _user = null;
    await _prefs.remove('auth_token');
    _apiService.clearAuthToken();
    notifyListeners();
  }
}