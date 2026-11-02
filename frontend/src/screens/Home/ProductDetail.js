import React, { useState, useLayoutEffect, useContext, useEffect, useRef } from 'react';
import { View, Text, ScrollView, Image, TouchableOpacity, Dimensions, Modal, TextInput, Linking, Alert, TouchableWithoutFeedback } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCartWishlist } from '../../context/CartWishlistContext';
import { AuthContext } from '../../context/AuthContext';
import getPusherClient from '../../utils/pusher';
import styles from './ProductDetail.styles';
import RatingStars from '../../components/commerce/RatingStars';
import ReportModal from '../../components/ReportModal';
import { isItemNewlyAdded } from '../../utils/itemUtils';

const { width } = Dimensions.get('window');

export default function ProductDetailScreen({ route, navigation }) {
  const [item, setItem] = useState(route.params?.item || {});
  const { addToCart, toggleWishlist, wishlistItemIds } = useCartWishlist();
  const { user } = useContext(AuthContext);
  const isAdminView = user?.role === 'admin';
  
  const [activeSlide, setActiveSlide] = useState(0);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [wishlistUpdating, setWishlistUpdating] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const fullScreenScrollRef = useRef(null);

  const itemId = item.id || item._id;

  // Real-time listener for price changes, discount offers, and item availability
  useEffect(() => {
    if (!itemId) return;
    const pusher = getPusherClient();
    if (!pusher) return;
    const channel = pusher.subscribe('market-items');

    const onUpdate = (data) => {
      if (data && String(data.itemId || data.item?._id || data.item?.id) === String(itemId)) {
        setItem((prev) => ({
          ...prev,
          ...(data.item || {}),
          ...(typeof data.newPrice !== 'undefined' ? { price: data.newPrice } : {}),
          ...(typeof data.originalPrice !== 'undefined' ? { original_price: data.originalPrice } : {}),
          ...(data.isRestored ? { price: data.restoredPrice, original_price: null } : {}),
        }));
      }
    };

    const onDelete = (data) => {
      if (data && String(data.itemId) === String(itemId)) {
        setItem((prev) => ({ ...prev, is_active: false, is_deleted: true }));
      }
    };

    channel.bind('item:updated', onUpdate);
    channel.bind('item:deleted', onDelete);

    return () => {
      channel.unbind('item:updated', onUpdate);
      channel.unbind('item:deleted', onDelete);
    };
  }, [itemId]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F2F5', borderRadius: 8, paddingHorizontal: 10, height: 40, width: '100%' }}>
          <Ionicons name="search" size={20} color="#565959" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search items"
            style={{ flex: 1, fontSize: 16, color: '#0F1111' }}
            placeholderTextColor="#565959"
            returnKeyType="search"
            onSubmitEditing={(e) => {
              if (e.nativeEvent.text.trim()) {
                navigation.navigate('HomeMain', { searchQuery: e.nativeEvent.text.trim() });
              }
            }}
          />
        </View>
      ),
      headerTitleContainerStyle: { width: '85%', paddingRight: 10 },
    });
  }, [navigation]);

  const isWishlisted = wishlistItemIds.includes(itemId);
  
  const sId = typeof item.seller_id === 'object' ? (item.seller_id.id || item.seller_id._id) : (item.seller_id || (typeof item.seller === 'object' ? (item.seller.id || item.seller._id) : item.seller));
  const currentUserId = user?.id || user?._id;
  const isOwnItem = sId && currentUserId && String(sId) === String(currentUserId);
  const displaySellerName = isOwnItem ? 'You' : (item.seller_name || (typeof item.seller_id === 'object' ? item.seller_id.full_name : null) || (typeof item.seller === 'object' ? item.seller.full_name : 'Seller'));

  const handleToggleWishlistClick = async () => {
    if (wishlistUpdating) return;
    setWishlistUpdating(true);
    await toggleWishlist(item);
    setWishlistUpdating(false);
  };

  const handleAddToCartClick = () => {
    setConfirmModalVisible(true);
  };

  const confirmAddToCart = async () => {
    await addToCart(item, 1);
    setConfirmModalVisible(false);
  };

  const handleBuyNow = () => {
    if (item.is_currently_rented) return;
    navigation.navigate('Checkout', { 
      checkoutItems: [{
        id: item.id || item._id,
        name: item.name,
        price: item.price,
        listing_type: item.listing_type,
        rental_period: item.rental_period,
        quantity: 1,
        seller_id: item.seller_id?.id || item.seller_id?._id || item.seller_id,
        seller_name: item.seller_name || item.seller_id?.full_name || 'Campus Seller',
        seller_photo: item.seller_photo || item.seller_id?.profile_photo_url || null,
        images: item.images || [],
      }],
      fromCart: false
    });
  };

  const images = item.images && item.images.length > 0
    ? item.images
    : ['https://via.placeholder.com/400'];

  const dynamicSellerPhoto = item.seller_image || (typeof item.seller_id === 'object' ? item.seller_id.profile_photo_url : null) || (typeof item.seller === 'object' ? item.seller.profile_photo_url : null);
  const sellerImage = dynamicSellerPhoto
    ? { uri: dynamicSellerPhoto }
    : { uri: 'https://via.placeholder.com/100' };

  const handleScroll = (event) => {
    const slideSize = event.nativeEvent.layoutMeasurement.width;
    const index = Math.floor(event.nativeEvent.contentOffset.x / slideSize);
    setActiveSlide(index);
  };

  const formatDate = (dateString) => {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        {/* TOP SECTION: Seller, Ratings, Title */}
        <View style={styles.topHeaderContainer}>
          <View style={styles.storeRow}>
            <View>
              <View style={styles.storeNameRow}>
                <Image source={sellerImage} style={styles.storeIcon} />
                <Text style={styles.storeNameText}>{displaySellerName}</Text>
              </View>
              {!isAdminView && (
                <TouchableOpacity onPress={() => {
                  const sId = typeof item.seller_id === 'object' ? (item.seller_id.id || item.seller_id._id) : (item.seller_id || (typeof item.seller === 'object' ? (item.seller.id || item.seller._id) : item.seller));
                  const sImage = item.seller_image || (typeof item.seller_id === 'object' ? item.seller_id.profile_photo_url : null) || (typeof item.seller === 'object' ? item.seller.profile_photo_url : null);
                  
                  navigation.navigate('SellerStore', {
                    sellerId: sId,
                    sellerName: displaySellerName || (typeof item.seller === 'object' ? item.seller.full_name : 'Seller'),
                    sellerImage: sImage
                  });
                }}>
                  <Text style={styles.visitStoreText}>Visit the store</Text>
                </TouchableOpacity>
              )}
            </View>
            
            <View style={styles.ratingSummaryTop}>
              <Text style={styles.ratingStarsTop}>
                {item.average_rating > 0 ? '★'.repeat(Math.round(item.average_rating)) + '☆'.repeat(5 - Math.round(item.average_rating)) : '☆☆☆☆☆'}
              </Text>
              <Text style={styles.ratingValueTop}>{item.ratings_count}</Text>
            </View>
          </View>
          
          <Text style={styles.productTitle}>{item.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <Text style={styles.statsText}>{item.quantity > 0 ? `${item.quantity} available` : 'Out of stock'}</Text>
            {isItemNewlyAdded(item) && (
              <View style={styles.newlyAddedBadge}>
                <Ionicons name="sparkles" size={11} color="#059669" />
                <Text style={styles.newlyAddedBadgeText}>Newly Added</Text>
              </View>
            )}
          </View>
        </View>

        {/* IMAGE SECTION */}
        <View style={styles.carouselContainer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleScroll}
          >
            {images.map((img, index) => (
              <TouchableOpacity
                key={index}
                activeOpacity={0.9}
                onPress={() => {
                  setSelectedPhotoIndex(index);
                  setPhotoViewerVisible(true);
                }}
              >
                <Image source={{ uri: img }} style={styles.carouselImage} />
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Image Counter */}
          {images.length > 1 && (
            <View style={styles.imageCounter}>
              <Text style={styles.imageCounterText}>{activeSlide + 1}/{images.length}</Text>
            </View>
          )}

          {/* Wishlist Button over Image */}
          {!isAdminView && !isOwnItem && (
            <TouchableOpacity
              style={styles.wishlistButton}
              onPress={handleToggleWishlistClick}
              disabled={wishlistUpdating}
              accessibilityLabel={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              activeOpacity={0.8}
            >
              <Ionicons name={isWishlisted ? 'heart' : 'heart-outline'} size={24} color="#FF3B30" />
            </TouchableOpacity>
          )}
        </View>

        {/* PRICE & BUYING SECTION */}
        <View style={styles.buySection}>
          <View style={styles.priceRow}>
            <Text style={styles.currencySymbol}>₹</Text>
            <Text style={styles.priceText}>{item.price}</Text>
            {item.listing_type === 'rent' && (
              <Text style={styles.rentalPeriodText}>/ {item.rental_period || 'day'}</Text>
            )}
            {Boolean(item.original_price && Number(item.original_price) > Number(item.price)) && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 10 }}>
                <Text style={{ fontSize: 16, color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '500' }}>
                  ₹{item.original_price}
                </Text>
                <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: '#FDE68A' }}>
                  <Text style={{ fontSize: 12, color: '#B45309', fontWeight: '800' }}>
                    🔥 {Math.round(((item.original_price - item.price) / item.original_price) * 100)}% OFF
                  </Text>
                </View>
              </View>
            )}
          </View>

          {!isAdminView && !isOwnItem && (
            <>
              <TouchableOpacity 
                style={[styles.actionButtonYellow, item.is_currently_rented && styles.disabledButton]}
                activeOpacity={0.85}
                onPress={handleAddToCartClick}
                disabled={item.is_currently_rented}
              >
                <Ionicons name="cart-outline" size={20} color="#007185" />
                <Text style={styles.actionButtonYellowText}>Add to Cart</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.actionButtonOrange, item.is_currently_rented && styles.disabledButton]}
                activeOpacity={0.85}
                onPress={handleBuyNow}
                disabled={item.is_currently_rented}
              >
                <Ionicons name={item.listing_type === 'rent' ? 'timer-outline' : 'flash-outline'} size={19} color="#FFFFFF" />
                <Text style={styles.actionButtonOrangeText}>{item.is_currently_rented ? 'Currently Rented' : item.listing_type === 'rent' ? 'Rent Now' : 'Buy Now'}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <View style={styles.divider} />

        {/* DESCRIPTION SECTION */}
        <View style={styles.descriptionSection}>
          <Text style={styles.sectionTitle}>Product Details</Text>
          
          <View style={styles.badgesRow}>
            {item.listing_type && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {item.listing_type === 'rent' ? 'Rent' : 'Sale'}
                </Text>
              </View>
            )}
            {item.condition_rating && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  Condition: {{ 5: 'New', 4: 'Like New', 3: 'Good', 2: 'Fair', 1: 'Poor' }[item.condition_rating] || item.condition_rating.toString().replace('_', ' ')}
                </Text>
              </View>
            )}
            {item.category_name && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Category: {item.category_name}</Text>
              </View>
            )}
            {item.created_at && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Listed: {formatDate(item.created_at)}</Text>
              </View>
            )}
          </View>

          <Text style={styles.descriptionText}>{item.description || 'No description provided.'}</Text>

          {/* Seller Card */}
          <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Contact Seller</Text>
          <View style={styles.sellerCard}>
            <TouchableOpacity 
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
              onPress={() => {
                const sId = typeof item.seller_id === 'object' ? (item.seller_id.id || item.seller_id._id) : (item.seller_id || (typeof item.seller === 'object' ? (item.seller.id || item.seller._id) : item.seller));
                const sImage = item.seller_image || (typeof item.seller_id === 'object' ? item.seller_id.profile_photo_url : null) || (typeof item.seller === 'object' ? item.seller.profile_photo_url : null);
                navigation.navigate('SellerStore', {
                  sellerId: sId,
                  sellerName: displaySellerName || (typeof item.seller === 'object' ? item.seller.full_name : 'Seller'),
                  sellerImage: sImage
                });
              }}
            >
              <Image source={sellerImage} style={styles.sellerAvatar} />
              <View style={styles.sellerInfo}>
                <Text style={styles.sellerName}>{displaySellerName}</Text>
                {(() => {
                  const sellerPhone = typeof item.seller_id === 'object' ? item.seller_id.phone : (typeof item.seller === 'object' ? item.seller.phone : null);
                  return sellerPhone ? (
                    <Text style={styles.sellerSubtitle}>{sellerPhone}</Text>
                  ) : (
                    <Text style={styles.sellerSubtitle}>Verified Student</Text>
                  );
                })()}
              </View>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {isOwnItem ? (
                <Text style={{ fontSize: 12, color: '#DC2626', fontWeight: '500', marginRight: 4 }}>Your Item</Text>
              ) : (
                <>
                  {(() => {
                    const sellerPhone = typeof item.seller_id === 'object' ? item.seller_id.phone : (typeof item.seller === 'object' ? item.seller.phone : null);
                    if (sellerPhone) {
                      return (
                        <TouchableOpacity 
                          onPress={() => Linking.openURL(`tel:${sellerPhone}`)}
                          style={{ padding: 8, backgroundColor: '#E8F5E9', borderRadius: 20 }}
                        >
                          <Ionicons name="call" size={20} color="#2E7D32" />
                        </TouchableOpacity>
                      );
                    }
                    return null;
                  })()}
                  
                  {!isAdminView && (
                    <TouchableOpacity 
                      onPress={() => navigation.navigate('Messages', {
                        screen: 'ChatThread',
                        params: {
                          itemId: item._id || item.id,
                          otherUserId: typeof item.seller_id === 'object' ? (item.seller_id.id || item.seller_id._id) : (item.seller_id || (typeof item.seller === 'object' ? (item.seller.id || item.seller._id) : item.seller)),
                          itemName: item.name,
                          otherUserName: item.seller_name || (typeof item.seller === 'object' ? item.seller.full_name : 'Seller'),
                          otherUserPhoto: item.seller_image || (typeof item.seller_id === 'object' ? item.seller_id.profile_photo_url : null) || (typeof item.seller === 'object' ? item.seller.profile_photo_url : null),
                        }
                      })}
                      style={{ padding: 8, backgroundColor: '#E0E7FF', borderRadius: 20, marginLeft: 8 }}
                    >
                      <Ionicons name="chatbubble" size={20} color="#0052CC" />
                    </TouchableOpacity>
                  )}
                </>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Add to Cart Confirmation Modal */}
      <Modal
        visible={confirmModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, alignItems: 'center', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.15, shadowRadius: 20 }}>
            <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: '#E6F7F9', justifyContent: 'center', alignItems: 'center', marginBottom: 16 }}>
              <Ionicons name="cart-outline" size={30} color="#007185" />
            </View>
            <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 8, textAlign: 'center' }}>Add to Cart?</Text>
            <Text style={{ fontSize: 13.5, color: '#64748B', marginBottom: 24, textAlign: 'center', lineHeight: 20 }}>
              Are you sure you want to add "{item.name}" to your cart?
            </Text>
            
            <View style={{ width: '100%', flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity 
                style={{ flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 13, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' }}
                onPress={() => setConfirmModalVisible(false)}
                activeOpacity={0.7}
              >
                <Text style={{ color: '#475569', fontSize: 14.5, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={{ flex: 1, backgroundColor: '#007185', paddingVertical: 13, borderRadius: 10, alignItems: 'center', shadowColor: '#007185', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 6, elevation: 3 }}
                onPress={confirmAddToCart}
                activeOpacity={0.7}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' }}>Add to Cart</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Full Screen Photo Viewer Modal (Matches Profile page photo viewer) */}
      <Modal 
        visible={photoViewerVisible} 
        transparent={true} 
        animationType="fade"
        onRequestClose={() => setPhotoViewerVisible(false)}
      >
        <View style={styles.photoViewerContainer}>
          <SafeAreaView style={{ flex: 1 }}>
            <TouchableOpacity 
              style={styles.photoViewerCloseButton} 
              onPress={() => setPhotoViewerVisible(false)}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={30} color="#FFF" />
            </TouchableOpacity>

            {images.length > 1 && (
              <View style={styles.photoViewerCounter}>
                <Text style={styles.photoViewerCounterText}>
                  {selectedPhotoIndex + 1} / {images.length}
                </Text>
              </View>
            )}

            <ScrollView
              ref={fullScreenScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / width);
                setSelectedPhotoIndex(idx);
              }}
              onLayout={() => {
                if (fullScreenScrollRef.current && selectedPhotoIndex > 0) {
                  fullScreenScrollRef.current.scrollTo({ x: selectedPhotoIndex * width, animated: false });
                }
              }}
              style={{ flex: 1 }}
            >
              {images.map((imgUri, idx) => (
                <TouchableWithoutFeedback key={idx} onPress={() => setPhotoViewerVisible(false)}>
                  <View style={[styles.photoViewerContent, { width }]}>
                    <TouchableWithoutFeedback>
                      <Image
                        source={{ uri: imgUri }}
                        style={styles.photoViewerImage}
                        resizeMode="contain"
                      />
                    </TouchableWithoutFeedback>
                  </View>
                </TouchableWithoutFeedback>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>


    </View>
  );
}
