var svg = document.querySelector("svg");
var cursor = svg.createSVGPoint();
var arrows = document.querySelector(".arrows");
var randomAngle = 0;
var hitDetected = false;

// center of target
var target = {
	x: 900,
	y: 249.5
};

// target intersection line segment
var lineSegment = {
	x1: 875,
	y1: 280,
	x2: 925,
	y2: 220
};

// bow rotation point
var pivot = {
	x: 100,
	y: 250
};

// Set up initial state
aim({
	clientX: 320,
	clientY: 300
});

// set up start drag event
window.addEventListener("mousedown", draw);

function draw(e) {
	// pull back arrow
	randomAngle = (Math.random() * Math.PI * 0.03) - 0.015;
	hitDetected = false; // Reset hit detection for new arrow
	gsap.to(".arrow-angle use", 0.3, {
		opacity: 1
	});
	window.addEventListener("mousemove", aim);
	window.addEventListener("mouseup", loose);
	aim(e);
}

function aim(e) {
	// get mouse position in relation to svg position and scale
	var point = getMouseSVG(e);
	point.x = Math.min(point.x, pivot.x - 7);
	point.y = Math.max(point.y, pivot.y + 7);
	var dx = point.x - pivot.x;
	var dy = point.y - pivot.y;
	
	// Make it more difficult by adding random angle each time
	var angle = Math.atan2(dy, dx) + randomAngle;
	var bowAngle = angle - Math.PI;
	var distance = Math.min(Math.sqrt((dx * dx) + (dy * dy)), 50);
	var scale = Math.min(Math.max(distance / 30, 1), 2);
	
	// Animate bow scale and rotation
	gsap.to("#bow", 0.3, {
		scaleX: scale,
		rotation: bowAngle + "rad",
		transformOrigin: "right center"
	});
	
	// Animate arrow angle group
	gsap.to(".arrow-angle", 0.3, {
		rotation: bowAngle + "rad",
		svgOrigin: "100 250"
	});
	
	// Animate arrow pull back distance
	gsap.to(".arrow-angle use", 0.3, {
		x: -distance
	});
	
	// Animate bow string pull
	var arrowX = Math.min(pivot.x - ((1 / scale) * distance), 88);
	gsap.to("#bow polyline", 0.3, {
		attr: {
			points: "88,200 " + arrowX + ",250 88,300"
		}
	});

	// Calculate and animate arc
	var radius = distance * 9;
	var offset = {
		x: (Math.cos(bowAngle) * radius),
		y: (Math.sin(bowAngle) * radius)
	};
	var arcWidth = offset.x * 3;

	gsap.to("#arc", 0.3, {
		attr: {
			d: "M100,250c" + offset.x + "," + offset.y + "," + (arcWidth - offset.x) + "," + (offset.y + 50) + "," + arcWidth + ",50"
		},
		autoAlpha: distance / 60
	});

}

function loose() {
	// release arrow
	window.removeEventListener("mousemove", aim);
	window.removeEventListener("mouseup", loose);

	// Animate bow release
	gsap.to("#bow", 0.4, {
		scaleX: 1,
		transformOrigin: "right center",
		ease: "elastic.out(1, 0.4)"
	});
	gsap.to("#bow polyline", 0.4, {
		attr: {
			points: "88,200 88,250 88,300"
		},
		ease: "elastic.out(1, 0.4)"
	});
	
	// duplicate arrow
	var newArrow = document.createElementNS("http://www.w3.org/2000/svg", "use");
	newArrow.setAttributeNS('http://www.w3.org/1999/xlink', 'href', "#arrow");
	arrows.appendChild(newArrow);

	// Get the arc path and convert to bezier points manually
	var arcPath = document.querySelector("#arc");
	var pathData = arcPath.getAttribute("d");
	var bezierData = parseSVGPathData(pathData);
	
	// Animate arrow using bezier path
	animateAlongPath(newArrow, bezierData);
	
	gsap.to("#arc", 0.3, {
		opacity: 0
	});
	
	//hide previous arrow
	gsap.set(".arrow-angle use", {
		opacity: 0
	});
}

function parseSVGPathData(pathData) {
	// Parse SVG path data to get bezier curve parameters
	var regex = /M([\d.]+),([\d.]+)c([\d.\-,\s]+)/;
	var match = pathData.match(regex);
	
	if (match) {
		var startX = parseFloat(match[1]);
		var startY = parseFloat(match[2]);
		var coords = match[3].trim().split(/[\s,]+/).map(parseFloat);
		
		// For cubic bezier: we have 6 values (x1,y1, x2,y2, x,y)
		return {
			x0: startX,
			y0: startY,
			x1: startX + coords[0],
			y1: startY + coords[1],
			x2: startX + coords[2],
			y2: startY + coords[3],
			x3: startX + coords[4],
			y3: startY + coords[5]
		};
	}
	return null;
}

function animateAlongPath(element, bezier) {
	// Animate element along bezier curve
	var tween = gsap.to(element, {
		duration: 0.5,
		ease: "none",
		onUpdate: function() {
			var progress = tween.progress();
			var point = cubicBezierAtT(bezier, progress);
			
			// Calculate rotation based on tangent
			var tangent = cubicBezierTangent(bezier, progress);
			var angle = Math.atan2(tangent.y, tangent.x) * 180 / Math.PI;
			
			gsap.set(element, {
				x: point.x,
				y: point.y,
				rotation: angle
			});
			
			// Check for hit and stop tween if hit
			if (checkHit(element, point.x, point.y, angle, tween)) {
				tween.kill();
			}
		},
		onComplete: onMiss
	});
	
	return tween;
}

function cubicBezierAtT(bezier, t) {
	// Calculate point on cubic bezier curve at parameter t
	var mt = 1 - t;
	var mt2 = mt * mt;
	var mt3 = mt2 * mt;
	var t2 = t * t;
	var t3 = t2 * t;
	
	return {
		x: bezier.x0 * mt3 + 3 * bezier.x1 * mt2 * t + 3 * bezier.x2 * mt * t2 + bezier.x3 * t3,
		y: bezier.y0 * mt3 + 3 * bezier.y1 * mt2 * t + 3 * bezier.y2 * mt * t2 + bezier.y3 * t3
	};
}

function cubicBezierTangent(bezier, t) {
	// Calculate tangent (derivative) of cubic bezier curve at parameter t
	var mt = 1 - t;
	var mt2 = mt * mt;
	var t2 = t * t;
	
	return {
		x: 3 * mt2 * (bezier.x1 - bezier.x0) + 6 * mt * t * (bezier.x2 - bezier.x1) + 3 * t2 * (bezier.x3 - bezier.x2),
		y: 3 * mt2 * (bezier.y1 - bezier.y0) + 6 * mt * t * (bezier.y2 - bezier.y1) + 3 * t2 * (bezier.y3 - bezier.y2)
	};
}

function checkHit(arrow, x, y, rotation, tween) {
	if (hitDetected) return true;
	
	var radians = rotation * Math.PI / 180;
	var arrowSegment = {
		x1: x,
		y1: y,
		x2: (Math.cos(radians) * 60) + x,
		y2: (Math.sin(radians) * 60) + y
	};

	var intersection = getIntersection(arrowSegment, lineSegment);
	if (intersection && intersection.segment1 && intersection.segment2) {
		hitDetected = true;
		var dx = intersection.x - target.x;
		var dy = intersection.y - target.y;
		var distance = Math.sqrt((dx * dx) + (dy * dy));
		var selector = ".hit";
		if (distance < 7) {
			selector = ".bullseye";
		}
		showMessage(selector);
		return true; // Return true to indicate hit
	}
	return false; // Return false if no hit
}

function onMiss() {
	// Damn!
	if (!hitDetected) {
		showMessage(".miss");
	}
}

function showMessage(selector) {
	// handle all text animations by providing selector
	gsap.killTweensOf(selector);
	gsap.killTweensOf(selector + " path");

	gsap.set(selector, {
		autoAlpha: 1
	});
    
	// Stagger FromTo for appearing text
	gsap.fromTo(selector + " path", {
		rotation: -5,
		scale: 0,
		transformOrigin: "center"
	}, {
		scale: 1,
		ease: "back.out",
		duration: 0.5,
		stagger: 0.05
	});

	// Stagger To for disappearing text
	gsap.to(selector + " path", {
		delay: 2,
		rotation: 20,
		scale: 0,
		ease: "back.in",
		duration: 0.3,
		stagger: 0.03
	});
}

function getMouseSVG(e) {
	// normalize mouse position within svg coordinates
	cursor.x = e.clientX;
	cursor.y = e.clientY;
	return cursor.matrixTransform(svg.getScreenCTM().inverse());
}

function getIntersection(segment1, segment2) {
	// find intersection point of two line segments and whether or not the point is on either line segment
	var dx1 = segment1.x2 - segment1.x1;
	var dy1 = segment1.y2 - segment1.y1;
	var dx2 = segment2.x2 - segment2.x1;
	var dy2 = segment2.y2 - segment2.y1;
	var cx = segment1.x1 - segment2.x1;
	var cy = segment1.y1 - segment2.y1;
	var denominator = dy2 * dx1 - dx2 * dy1;
	if (denominator == 0) {
		return null;
	}
	var ua = (dx2 * cy - dy2 * cx) / denominator;
	var ub = (dx1 * cy - dy1 * cx) / denominator;
	return {
		x: segment1.x1 + ua * dx1,
		y: segment1.y1 + ua * dy1,
		segment1: ua >= 0 && ua <= 1,
		segment2: ub >= 0 && ub <= 1
	};
}