import React, { useEffect, useRef } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const CreativeLoader = ({ size = 40, color = '#2ABB8C', strokeWidth = 3 }) => {
    const rotation = useRef(new Animated.Value(0)).current;
    const pulse = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        // Rotation animation
        Animated.loop(
            Animated.timing(rotation, {
                toValue: 1,
                duration: 1000,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        ).start();

        // Pulsing core animation
        Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, {
                    toValue: 1,
                    duration: 800,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(pulse, {
                    toValue: 0.6,
                    duration: 800,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, []);

    const rotateData = rotation.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    const radius = size / 2 - strokeWidth;
    const center = size / 2;

    // Create a 270 degree arc path
    const arcPath = `M ${center} ${strokeWidth} A ${radius} ${radius} 0 1 1 ${strokeWidth} ${center}`;

    return (
        <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
            <Animated.View style={{ transform: [{ rotate: rotateData }] }}>
                <Svg width={size} height={size}>
                    <Path
                        d={arcPath}
                        stroke={color}
                        strokeWidth={strokeWidth}
                        fill="none"
                        strokeLinecap="round"
                    />
                </Svg>
            </Animated.View>
            <Animated.View
                style={[
                    styles.core,
                    {
                        width: size / 4,
                        height: size / 4,
                        backgroundColor: color,
                        borderRadius: size / 8,
                        opacity: pulse,
                        transform: [{ scale: pulse }],
                        position: 'absolute',
                    },
                ]}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    core: {
        shadowColor: '#2ABB8C',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: 5,
        elevation: 3,
    },
});

export default CreativeLoader;
